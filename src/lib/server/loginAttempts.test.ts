import bcrypt from "bcryptjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { hashToken } from "./emailLinks";
import { ADDRESS_LIMIT, IP_LIMIT, logIn, PAIR_LIMIT, purgeLoginAttempts } from "./loginAttempts";
import { changePassword, hashPassword } from "./password";
import { resetPassword } from "./passwordReset";

const GOOD = "bon-secret";
const T0 = new Date("2026-12-31T10:00:00Z");
const at = (minutes: number) => new Date(T0.getTime() + minutes * 60_000);

let db: Awaited<ReturnType<typeof createTestDb>>;
let passwordHash: string;
beforeEach(async () => {
  db = await createTestDb();
  passwordHash ??= await hashPassword(GOOD);
  await db.prisma.user.createMany({ data: [{ id: "a", email: "a@t.fr", passwordHash }, { id: "b", email: "b@t.fr", passwordHash }] });
});
afterEach(async () => {
  vi.restoreAllMocks();
  await db.cleanup();
});

const attempt = (email: string, password: string, ip: string | null = "ip1", now = T0) => logIn(db.prisma, { email, password }, ip, now);
const wrong = (email = "a@t.fr", ip: string | null = "ip1", now = T0) => attempt(email, "mauvais-secret", ip, now);
const right = (email = "a@t.fr", ip: string | null = "ip1", now = T0) => attempt(email, GOOD, ip, now);
const rows = () => db.prisma.loginAttempt.count();
/** Tries already on record, without the cost of each. */
const seed = (n: number, of: (i: number) => { addressHash: string; ipHash: string | null }, createdAt = T0) =>
  db.prisma.loginAttempt.createMany({ data: Array.from({ length: n }, (_, i) => ({ ...of(i), createdAt })) });
const addressHash = async (email: string) => {
  await wrong(email, "probe");
  const row = await db.prisma.loginAttempt.findFirstOrThrow({ where: { ipHash: "probe" } });
  await db.prisma.loginAttempt.deleteMany({ where: { ipHash: "probe" } });
  return row.addressHash;
};

describe("one address from one connection", () => {
  it("blocks after 5 wrong ones, the right password included, but neither elsewhere nor another address", async () => {
    for (let i = 0; i < PAIR_LIMIT.max; i++) expect(await wrong()).toEqual({ ok: false });
    expect(await right()).toEqual({ ok: false, limit: { by: "address", retryIn: 900 } });
    expect(await right("a@t.fr", "ip2")).toMatchObject({ ok: true, user: { id: "a" } });
    expect(await right("b@t.fr")).toMatchObject({ ok: true, user: { id: "b" } });
    // Signing in elsewhere didn't free this connection.
    expect(await right()).toMatchObject({ ok: false, limit: { by: "address" } });
  });

  it("insisting while blocked isn't counted and doesn't make the wait longer", async () => {
    for (let i = 0; i < PAIR_LIMIT.max; i++) await wrong();
    for (let m = 1; m <= 14; m++) {
      expect(await wrong("a@t.fr", "ip1", at(m))).toEqual({ ok: false, limit: { by: "address", retryIn: (15 - m) * 60 } });
    }
    expect(await rows()).toBe(PAIR_LIMIT.max);
    expect(await right("a@t.fr", "ip1", at(15))).toMatchObject({ ok: true });
  });

  it("lets no more through when tries are sent at once", async () => {
    const all = await Promise.all(Array.from({ length: 12 }, () => wrong()));
    expect(all.filter((r) => !r.ok && !r.limit)).toHaveLength(PAIR_LIMIT.max);
    expect(await rows()).toBe(PAIR_LIMIT.max);
  });

  it("starts again from zero after a sign-in", async () => {
    for (let i = 0; i < PAIR_LIMIT.max - 1; i++) await wrong();
    expect(await right()).toMatchObject({ ok: true });
    expect(await rows()).toBe(0);
  });

  it("counts capitals and too short passwords too, and works without a known IP", async () => {
    for (const email of ["a@t.fr", "A@t.fr", "a@T.fr", "A@T.FR"]) await wrong(email, null);
    await attempt("a@t.fr", "court", null);
    expect(await right("a@t.fr", null)).toMatchObject({ limit: { by: "address" } });
  });

  it("isn't reset by an unconfirmed account made with the same address in capitals", async () => {
    await db.prisma.user.create({ data: { id: "fake", email: "A@t.fr", passwordHash, emailVerified: false } });
    for (let i = 0; i < PAIR_LIMIT.max - 1; i++) await wrong();
    expect(await right("A@t.fr")).toMatchObject({ ok: true, user: { id: "fake" } });
    await wrong();
    expect(await right()).toMatchObject({ limit: { by: "address" } });
  });
});

describe("one connection", () => {
  it("blocks every address after 30, and says it is the connection", async () => {
    await seed(IP_LIMIT.max, (i) => ({ addressHash: `x${i}`, ipHash: "ip1" }));
    expect(await right("a@t.fr", "ip1", at(5))).toEqual({ ok: false, limit: { by: "ip", retryIn: 600 } });
    expect(await rows()).toBe(IP_LIMIT.max);
    expect(await right("a@t.fr", "ip2")).toMatchObject({ ok: true });
    expect(await right("a@t.fr", "ip1", at(15))).toMatchObject({ ok: true });
  });

  it("is the one told when the address is blocked too", async () => {
    await seed(IP_LIMIT.max - PAIR_LIMIT.max, (i) => ({ addressHash: `x${i}`, ipHash: "ip1" }));
    for (let i = 0; i < PAIR_LIMIT.max; i++) await wrong("a@t.fr", "ip1", at(5));
    // Its own wait, not the address's longer one.
    expect(await right("a@t.fr", "ip1", at(6))).toEqual({ ok: false, limit: { by: "ip", retryIn: 540 } });
    expect(await right("a@t.fr", "ip1", at(15))).toEqual({ ok: false, limit: { by: "address", retryIn: 300 } });
  });
});

describe("one address from everywhere", () => {
  it("blocks after 50 in an hour, until a new password is chosen by email", async () => {
    const hash = await addressHash("a@t.fr");
    await seed(ADDRESS_LIMIT.max, (i) => ({ addressHash: hash, ipHash: `bot${i}` }));
    expect(await right("a@t.fr", "ip9", at(10))).toEqual({ ok: false, limit: { by: "address", retryIn: 3000 } });
    expect(await right("b@t.fr", "ip9")).toMatchObject({ ok: true });

    await db.prisma.passwordResetToken.create({ data: { userId: "a", email: "a@t.fr", tokenHash: hashToken("lien"), createdAt: T0, expiresAt: at(60) } });
    await resetPassword(db.prisma, { token: "lien", next: "nouveau-secret" }, at(10));
    expect(await attempt("a@t.fr", "nouveau-secret", "ip9", at(10))).toMatchObject({ ok: true });
  });

  it("doesn't stop the sign-in that follows a password change from the settings", async () => {
    const hash = await addressHash("a@t.fr");
    await seed(ADDRESS_LIMIT.max, (i) => ({ addressHash: hash, ipHash: `bot${i}` }));
    expect(await changePassword(db.prisma, { userId: "a", version: 0 }, { current: GOOD, next: "nouveau-secret" }, T0)).toMatchObject({ ok: true });
    expect(await attempt("a@t.fr", "nouveau-secret")).toMatchObject({ ok: true });
  });
});

describe("an address without an account", () => {
  it("costs the same and is blocked the same", async () => {
    const compare = vi.spyOn(bcrypt, "compare");
    await wrong("personne@t.fr");
    await wrong("a@t.fr");
    expect(compare).toHaveBeenCalledTimes(2);
    const [unknown, known] = compare.mock.calls.map(([, hash]) => bcrypt.getRounds(hash as string));
    expect(unknown).toBe(known);
    for (let i = 1; i < PAIR_LIMIT.max; i++) await wrong("personne@t.fr");
    expect(await wrong("personne@t.fr")).toEqual({ ok: false, limit: { by: "address", retryIn: 900 } });
  });
});

it("stores no address, no password, and drops the tries after a day", async () => {
  await wrong("a@t.fr", "ip1");
  const stored = JSON.stringify(await db.prisma.loginAttempt.findMany());
  for (const secret of ["a@t.fr", "mauvais"]) expect(stored).not.toContain(secret);
  await purgeLoginAttempts(db.prisma, at(23 * 60));
  expect(await rows()).toBe(1);
  await purgeLoginAttempts(db.prisma, at(25 * 60));
  expect(await rows()).toBe(0);
});
