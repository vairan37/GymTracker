import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { changePassword, checkCredentials, hashPassword, MAX_ATTEMPTS } from "@/lib/server/password";
import { checkToken } from "@/lib/server/sessionToken";

// The real route over a real database; only the session cookie is faked.
const fake = vi.hoisted(() => ({ prisma: null as unknown, session: null as unknown, signIn: null as unknown }));
vi.mock("@/lib/db", () => ({ get prisma() { return fake.prisma; } }));
vi.mock("@/auth", () => ({ auth: async () => fake.session, signIn: (...args: unknown[]) => (fake.signIn as (...a: unknown[]) => unknown)(...args) }));
const later = vi.hoisted(() => [] as (() => Promise<void>)[]);
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (work: () => Promise<void>) => void later.push(work) }));
import { POST } from "./route";

const OLD = "ancien-secret";
const NEW = "nouveau-secret";
const post = (body: unknown) =>
  POST(new NextRequest("https://gym.test/api/account/password", { method: "POST", body: JSON.stringify(body) }));
const change = (over: object = {}) => post({ current: OLD, next: NEW, confirm: NEW, ...over });
const opens = async (password: string) => (await checkCredentials(db.prisma, { email: "a@t.fr", password })) != null;

let db: Awaited<ReturnType<typeof createTestDb>>;
let logged: string[];
beforeEach(async () => {
  db = await createTestDb();
  fake.prisma = db.prisma;
  await db.prisma.user.create({ data: { id: "a", email: "a@t.fr", passwordHash: await hashPassword(OLD) } });
  await db.prisma.user.create({ data: { id: "b", email: "b@t.fr", passwordHash: await hashPassword(OLD) } });
  fake.session = { user: { id: "a", sessionVersion: 0 } };
  fake.signIn = vi.fn(async () => "/");
  logged = [];
  for (const level of ["log", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation((...a) => void logged.push(a.join(" ")));
});
afterEach(async () => {
  vi.restoreAllMocks();
  await db.cleanup();
});

describe("POST /api/account/password", () => {
  it("opens the account with the new password only, and signs the other sessions out", async () => {
    const res = await change();
    expect([res.status, await res.json()]).toEqual([200, { signedIn: true }]);
    expect([await opens(NEW), await opens(OLD)]).toEqual([true, false]);
    // This device: a new session, opened with the new password.
    expect(fake.signIn).toHaveBeenCalledWith("credentials", { email: "a@t.fr", password: NEW, redirect: false });
    const find = (id: string) => db.prisma.user.findUnique({ where: { id } });
    expect(await checkToken({ id: "a" }, find)).toBeNull();
    expect(await checkToken({ id: "a", sessionVersion: 1 }, find)).not.toBeNull();
    expect(await checkToken({ id: "b" }, find)).not.toBeNull();
  });

  it.each([
    ["a wrong current password", { current: "pas-le-bon" }, "current"],
    ["a different confirmation", { confirm: "autre-secret" }, "confirm"],
    ["one too short", { next: "1234567", confirm: "1234567" }, "next"],
    ["one too long", { next: "x".repeat(201), confirm: "x".repeat(201) }, "next"],
    ["the same password", { next: OLD, confirm: OLD }, "next"],
  ])("refuses %s, next to its field", async (_, over, field) => {
    const res = await change(over);
    const text = await res.text();
    expect(res.status).toBe(400);
    expect(Object.keys(JSON.parse(text).fields)).toEqual([field]);
    expect(await opens(OLD)).toBe(true);
    for (const typed of [OLD, NEW, ...Object.values(over)]) expect(text + logged.join()).not.toContain(typed);
  });

  it("refuses without a session, for an unconfirmed account, and after a change made elsewhere", async () => {
    for (const session of [null, { user: { id: "a", emailPending: true } }, { user: { id: "gone" } }]) {
      fake.session = session;
      expect((await change()).status).toBe(401);
    }
    await db.prisma.user.update({ where: { id: "a" }, data: { sessionVersion: 1 } });
    fake.session = { user: { id: "a", sessionVersion: 0 } };
    expect((await change()).status).toBe(401);
    expect(await opens(OLD)).toBe(true);
  });

  it("takes the account from the session, never from the body", async () => {
    await change({ userId: "b", id: "b", email: "b@t.fr" });
    expect(await checkCredentials(db.prisma, { email: "b@t.fr", password: OLD })).not.toBeNull();
    expect(await opens(NEW)).toBe(true);
  });

  it("blocks after 5 wrong tries, even sent at once, the right password included", async () => {
    const wrong = await Promise.all(Array.from({ length: MAX_ATTEMPTS + 2 }, () => change({ current: "pas-le-bon" })));
    expect(wrong.map((r) => r.status).sort()).toEqual([400, 400, 400, 400, 400, 429, 429]);
    const res = await change();
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(14 * 60);
    expect(await opens(OLD)).toBe(true);
    // Per account.
    fake.session = { user: { id: "b" } };
    expect((await change()).status).toBe(200);
  });

  it.each(["user.findUnique", "passwordAttempt.deleteMany", "$executeRaw", "$transaction"])("changes nothing when the database fails at %s", async (call) => {
    fake.prisma = failingAt(call);
    const res = await change();
    expect([res.status, await res.json()]).toEqual([503, { error: "unavailable" }]);
    expect(logged.join()).not.toMatch(new RegExp(`${OLD}|${NEW}`));
    expect(await opens(OLD)).toBe(true);
    expect(fake.signIn).not.toHaveBeenCalled();
  });

  it("tells when the change went through but this device must sign in again", async () => {
    fake.signIn = async () => Promise.reject(new Error("down"));
    const res = await change();
    expect([res.status, await res.json()]).toEqual([200, { signedIn: false }]);
    expect(await opens(NEW)).toBe(true);
  });
});

describe("changePassword", () => {
  const session = { userId: "a", version: 0 };
  const at = (minutes: number) => new Date(Date.UTC(2026, 11, 31, 10, minutes));
  const wrong = (now: Date) => changePassword(db.prisma, session, { current: "pas-le-bon", next: NEW }, now);

  it("lets try again 15 minutes after the first wrong one, and forgets them once changed", async () => {
    for (let i = 0; i < MAX_ATTEMPTS; i++) expect(await wrong(at(i))).toMatchObject({ reason: "wrong-password" });
    expect(await wrong(at(10))).toEqual({ ok: false, reason: "limited", retryIn: 5 * 60 });
    expect(await changePassword(db.prisma, session, { current: OLD, next: NEW }, at(15))).toMatchObject({ ok: true });
    expect(await db.prisma.passwordAttempt.count()).toBe(0);
  });

  it("lets only one of two changes at once through", async () => {
    const results = await Promise.all([NEW, "encore-un-autre"].map((next) => changePassword(db.prisma, session, { current: OLD, next })));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });
});

/** The database, down from one call on. */
function failingAt(path: string) {
  const down = () => Promise.reject(new Error("down"));
  const [model, method] = path.split(".");
  return new Proxy(db.prisma, {
    get(target, key) {
      const value = Reflect.get(target, key) as object;
      if (key !== model) return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(target) : value;
      return method ? new Proxy(value, { get: (m, k) => (k === method ? down : Reflect.get(m, k)) }) : down;
    },
  });
}
