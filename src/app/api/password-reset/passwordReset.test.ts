import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { EmailError, type Email } from "@/lib/server/email";
import { confirmEmail, sendVerification } from "@/lib/server/emailVerification";
import { changePassword, checkCredentials, hashPassword, MAX_ATTEMPTS } from "@/lib/server/password";
import { checkToken } from "@/lib/server/sessionToken";

// The real routes over a real database; only the session cookie, the emails
// and the moment the answer leaves are faked.
const fake = vi.hoisted(() => ({
  prisma: null as unknown,
  session: null as unknown,
  mails: [] as unknown[],
  sendError: null as unknown,
  later: [] as (() => Promise<void>)[],
}));
vi.mock("@/lib/db", () => ({ get prisma() { return fake.prisma; } }));
vi.mock("@/auth", () => ({ auth: async () => fake.session, signIn: async () => "/" }));
vi.mock("next/server", async (original) => ({
  ...(await original<object>()),
  after: (work: () => Promise<void>) => void fake.later.push(work),
}));
vi.mock("@/lib/server/email", async (original) => ({
  ...(await original<object>()),
  sendEmail: async (email: unknown) => {
    if (fake.sendError) throw fake.sendError;
    fake.mails.push(email);
  },
}));
import { POST as requestRoute } from "./request/route";
import { POST as checkRoute } from "./check/route";
import { POST as confirmRoute } from "./confirm/route";
import { POST as linkRoute } from "../account/password/reset-link/route";
import { POST as changeRoute } from "../account/password/route";

const OLD = "ancien-secret";
const NEW = "nouveau-secret";
const T0 = new Date("2026-12-31T10:00:00.000Z");
let clock: number;
const wait = (seconds: number) => vi.setSystemTime((clock += seconds * 1000));

const post = (body: unknown, ip = "1.2.3.4") =>
  new NextRequest("https://evil.test/api", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "x-forwarded-for": ip, host: "evil.test" },
  });
/** Runs what was left for after the answer. */
const settle = async () => {
  for (const work of fake.later.splice(0)) await work();
};
const read = async (res: Response) => [res.status, await res.json()];
const ask = async (email: string, ip?: string) => {
  const answer = await read(await requestRoute(post({ email }, ip)));
  await settle();
  return answer;
};
const mails = () => fake.mails as Email[];
const resetMails = () => mails().filter((m) => m.text.includes("/reset-password#"));
const lastToken = () => /reset-password#([\w-]+)/.exec(resetMails().at(-1)!.text)![1];
const confirm = async (token: string, next = NEW, again = next) => read(await confirmRoute(post({ token, next, confirm: again })));
const opens = async (email: string, password: string) => (await checkCredentials(db.prisma, { email, password })) != null;
const signIn = (id: string, sessionVersion = 0) => (fake.session = { user: { id, sessionVersion } });

/** The database, failing on one of its parts. */
const without = (part: string) =>
  new Proxy(db.prisma, {
    get(target, key) {
      if (key === part) throw new Error("down");
      const value = Reflect.get(target, key) as unknown;
      return typeof value === "function" ? value.bind(target) : value;
    },
  });

let db: Awaited<ReturnType<typeof createTestDb>>;
let logged: string[];
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: (clock = T0.getTime()) });
  vi.stubEnv("APP_URL", "https://gym.test");
  db = await createTestDb();
  Object.assign(fake, { prisma: db.prisma, session: null, mails: [], sendError: null, later: [] });
  const passwordHash = await hashPassword(OLD);
  for (const id of ["a", "b"]) await db.prisma.user.create({ data: { id, email: `${id}@t.fr`, passwordHash } });
  logged = [];
  for (const level of ["log", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation((...a) => void logged.push(a.join(" ")));
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  await db.cleanup();
});

describe("from the login page", () => {
  it("opens the account with the new password only, and signs every session out", async () => {
    expect(await ask("a@t.fr")).toEqual([200, { ok: true }]);
    // Asking changes nothing.
    expect(await opens("a@t.fr", OLD)).toBe(true);
    expect(resetMails()).toMatchObject([{ to: "a@t.fr", text: expect.stringContaining("https://gym.test/reset-password#") }]);

    const token = lastToken();
    for (let i = 0; i < 2; i++) expect(await read(await checkRoute(post({ token })))).toEqual([200, { state: "valid", email: "a@t.fr" }]);
    expect(await confirm(token)).toEqual([200, { state: "changed", otherAccount: false }]);
    expect([await opens("a@t.fr", NEW), await opens("a@t.fr", OLD)]).toEqual([true, false]);
    expect(await opens("b@t.fr", OLD)).toBe(true);
    const find = (id: string) => db.prisma.user.findUnique({ where: { id } });
    expect(await checkToken({ id: "a" }, find)).toBeNull();
    expect(await checkToken({ id: "b" }, find)).not.toBeNull();

    await settle();
    const notice = mails().at(-1)!;
    expect(notice).toMatchObject({ to: "a@t.fr", subject: "Ton mot de passe a été changé" });
    expect(notice.text + notice.html).not.toMatch(new RegExp(`https?://|${NEW}|${token}`));
    expect(await confirm(token, "encore-un-autre")).toEqual([410, { state: "used" }]);
  });

  it("answers the same for an unknown address, before looking the account up", async () => {
    // Reaching for the accounts would fail the request.
    fake.prisma = without("user");
    const answers = [];
    for (const email of ["a@t.fr", "inconnu@t.fr"]) {
      const res = await requestRoute(post({ email }));
      answers.push([res.status, await res.text(), [...res.headers]]);
    }
    expect(answers[0]).toEqual(answers[1]);
    expect(answers[0][0]).toBe(200);
    fake.prisma = db.prisma;
    fake.later = [];
    wait(61);
    await ask("a@t.fr");
    // Over the address's limit too, asked again at once.
    expect(await ask("a@t.fr")).toEqual(await ask("inconnu@t.fr"));
    expect(resetMails()).toHaveLength(1);
  });

  it("doesn't let the caller see that someone else asked for an address", async () => {
    signIn("a");
    await linkRoute(post({}, "9.9.9.9"));
    // The requests before the IP's limit are as many for both.
    const until429 = async (email: string, ip: string) => {
      for (let i = 0; ; i++) if ((await ask(email, ip))[0] === 429) return i;
    };
    expect(await until429("a@t.fr", "5.5.5.5")).toBe(10);
    expect(await until429("inconnu@t.fr", "6.6.6.6")).toBe(10);
  });

  it("logs an email that didn't leave, without the address nor the link, and lets ask again", async () => {
    fake.sendError = new EmailError("http 500");
    expect(await ask("a@t.fr")).toEqual([200, { ok: true }]);
    expect(logged).toEqual(["[password] reset email not sent: http 500"]);
    fake.sendError = null;
    await ask("a@t.fr");
    expect(resetMails()).toHaveLength(1);
  });

  it("confirms the address of an account still waiting for it, and keeps out who opened it", async () => {
    await db.prisma.user.update({ where: { id: "a" }, data: { emailVerified: false } });
    await ask("a@t.fr");
    await confirm(lastToken());
    expect(await checkCredentials(db.prisma, { email: "a@t.fr", password: NEW })).toMatchObject({ emailPending: false });
    expect(await opens("a@t.fr", OLD)).toBe(false);
  });

  it("refuses an address that isn't one, and a database that doesn't answer", async () => {
    expect((await ask("pas-une-adresse"))[0]).toBe(400);
    fake.prisma = { passwordResetRequest: { deleteMany: () => Promise.reject(new Error("down a@t.fr")) } };
    expect(await ask("a@t.fr")).toEqual([503, { error: "unavailable" }]);
    expect(logged.join()).not.toContain("a@t.fr");
  });
});

describe("from the settings", () => {
  it("sends to the signed-in account's address, whatever the request says", async () => {
    signIn("a");
    expect(await read(await linkRoute(post({ email: "b@t.fr", userId: "b" })))).toEqual([200, { retryIn: 60 }]);
    expect(resetMails().map((m) => m.to)).toEqual(["a@t.fr"]);
    expect(await confirm(lastToken())).toEqual([200, { state: "changed", otherAccount: false }]);
    expect([await opens("a@t.fr", NEW), await opens("b@t.fr", OLD)]).toEqual([true, true]);
  });

  it("works once blocked by the wrong tries, which it clears", async () => {
    signIn("a");
    const change = (current: string) => changeRoute(post({ current, next: NEW, confirm: NEW }));
    for (let i = 0; i < MAX_ATTEMPTS; i++) await change("pas-le-bon");
    expect((await change(OLD)).status).toBe(429);
    expect((await linkRoute(post({}))).status).toBe(200);
    expect((await confirm(lastToken()))[0]).toBe(200);
    expect(await db.prisma.passwordAttempt.count()).toBe(0);
  });

  it("refuses without a session, for an account that is gone, and tells an email that didn't leave", async () => {
    expect((await linkRoute(post({}))).status).toBe(401);
    signIn("gone");
    expect((await linkRoute(post({}))).status).toBe(401);
    signIn("a");
    fake.sendError = new EmailError("network");
    expect((await linkRoute(post({}))).status).toBe(502);
    expect(await opens("a@t.fr", OLD)).toBe(true);
  });

  it("shares its limits with the login page: one a minute, five an hour", async () => {
    signIn("a");
    await ask("a@t.fr");
    wait(20);
    const res = await linkRoute(post({}));
    expect([res.status, res.headers.get("Retry-After")]).toEqual([429, "40"]);
    for (let i = 0; i < 4; i++) {
      wait(60);
      expect((await linkRoute(post({}, `7.7.7.${i}`))).status).toBe(200);
    }
    wait(60);
    expect(Number((await linkRoute(post({}, "8.8.8.8"))).headers.get("Retry-After"))).toBeGreaterThan(50 * 60);
    expect(resetMails()).toHaveLength(5);
    wait(3600);
    expect((await linkRoute(post({}))).status).toBe(200);
  });

  it("tells the owner of a change made with the current password, and voids the links waiting", async () => {
    signIn("a");
    await linkRoute(post({}));
    expect((await changeRoute(post({ current: OLD, next: NEW, confirm: NEW }))).status).toBe(200);
    await settle();
    expect(mails().at(-1)).toMatchObject({ to: "a@t.fr", subject: "Ton mot de passe a été changé" });
    expect(await confirm(lastToken(), "encore-un-autre")).toEqual([410, { state: "replaced" }]);
  });
});

describe("the link", () => {
  it("changes its own account only, whoever is signed in", async () => {
    await ask("a@t.fr");
    signIn("b");
    expect(await confirm(lastToken())).toEqual([200, { state: "changed", otherAccount: true }]);
    expect([await opens("a@t.fr", NEW), await opens("b@t.fr", OLD)]).toEqual([true, true]);
    expect(await db.prisma.user.findUnique({ where: { id: "b" } })).toMatchObject({ sessionVersion: 0 });
  });

  it("is refused expired, replaced or invalid", async () => {
    await ask("a@t.fr");
    const first = lastToken();
    wait(61);
    await ask("a@t.fr");
    expect(await confirm(first)).toEqual([410, { state: "replaced" }]);
    wait(3600);
    expect(await confirm(lastToken())).toEqual([410, { state: "expired" }]);
    expect(await read(await checkRoute(post({ token: lastToken() })))).toEqual([200, { state: "expired" }]);
    expect(await confirm("nope")).toEqual([410, { state: "invalid" }]);
    expect(await read(await confirmRoute(post(null)))).toEqual([410, { state: "invalid" }]);
    expect(await opens("a@t.fr", OLD)).toBe(true);
  });

  it("isn't a confirmation link, nor the other way round", async () => {
    await db.prisma.user.update({ where: { id: "a" }, data: { emailVerified: false } });
    const sent: Email[] = [];
    await sendVerification(db.prisma, "a", { ipHash: null, send: async (m) => void sent.push(m) });
    const confirmation = /#([\w-]+)/.exec(sent[0].text)![1];
    await ask("a@t.fr");
    expect(await confirm(confirmation)).toEqual([410, { state: "invalid" }]);
    expect(await confirmEmail(db.prisma, lastToken())).toBe("invalid");
    expect(await opens("a@t.fr", OLD)).toBe(true);
  });

  it("works for one of two sends at once", async () => {
    await ask("a@t.fr");
    const token = lastToken();
    const answers = await Promise.all([NEW, "encore-un-autre"].map((p) => confirm(token, p)));
    expect(answers.map(([status]) => status).sort()).toEqual([200, 410]);
    const winner = answers[0][0] === 200 ? NEW : "encore-un-autre";
    expect(await opens("a@t.fr", winner)).toBe(true);
    expect(await db.prisma.user.findUnique({ where: { id: "a" } })).toMatchObject({ sessionVersion: 1 });
  });

  it("isn't used up by a password that is refused, and is stored and logged nowhere", async () => {
    await ask("a@t.fr");
    const token = lastToken();
    expect(await confirm(token, "court")).toMatchObject([400, { fields: { next: expect.any(String) } }]);
    expect(await confirm(token, "x".repeat(201))).toMatchObject([400, { fields: { next: expect.any(String) } }]);
    expect(await confirm(token, NEW, "autre-secret")).toMatchObject([400, { fields: { confirm: expect.any(String) } }]);
    fake.prisma = without("$transaction");
    expect(await confirm(token)).toEqual([503, { error: "unavailable" }]);
    fake.prisma = db.prisma;
    expect(await opens("a@t.fr", OLD)).toBe(true);
    expect(JSON.stringify(await db.prisma.passwordResetToken.findMany()) + logged.join()).not.toContain(token);
    expect(JSON.stringify(await db.prisma.passwordResetRequest.findMany())).not.toMatch(/a@t\.fr|1\.2\.3\.4/);

    // The notice failing leaves the change as it is.
    fake.sendError = new EmailError("network");
    expect((await confirm(token))[0]).toBe(200);
    await settle();
    expect(await opens("a@t.fr", NEW)).toBe(true);
    expect(logged.join()).not.toMatch(new RegExp(`${NEW}|a@t\\.fr`));
  });

  it("stops working when the password was changed at the same time from the settings", async () => {
    await ask("a@t.fr");
    const token = lastToken();
    await changePassword(db.prisma, { userId: "a", version: 0 }, { current: OLD, next: "par-reglages" });
    expect((await confirm(token))[0]).toBe(410);
    expect(await opens("a@t.fr", "par-reglages")).toBe(true);
  });
});

it("keeps the request limits by IP, whatever the addresses", async () => {
  for (let i = 0; i < 10; i++) expect((await ask(`u${i}@t.fr`))[0]).toBe(200);
  const [status, body] = await ask("a@t.fr");
  expect([status, body]).toMatchObject([429, { error: "limited", retryIn: 3600 }]);
  expect((await ask("a@t.fr", "4.3.2.1"))[0]).toBe(200);
});
