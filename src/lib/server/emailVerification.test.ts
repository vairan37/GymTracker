import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { EmailError, sendEmail, type Email } from "./email";
import {
  ACCOUNT_HOURLY_LIMIT,
  changePendingEmail,
  confirmEmail,
  IP_HOURLY_LIMIT,
  LINK_TTL_MS,
  pendingEmailState,
  sendVerification,
} from "./emailVerification";
import { addressKey, ipHashOf } from "./emailLinks";
import { checkToken } from "./sessionToken";

let db: Awaited<ReturnType<typeof createTestDb>>;
let mails: Email[];
const send = async (email: Email) => void mails.push(email);
const T0 = new Date("2026-12-31T10:00:00.000Z");
const at = (seconds: number) => new Date(T0.getTime() + seconds * 1000);
const lastToken = () => /confirm-email#([\w-]+)/.exec(mails.at(-1)!.text)![1];
const signUp = (id: string) =>
  db.prisma.user.create({ data: { id, email: `${id}@t.fr`, passwordHash: "x", emailVerified: false } });
const resend = (now: Date, { id = "new", ipHash = null as string | null } = {}) =>
  sendVerification(db.prisma, id, { ipHash, send, now });
const isVerified = async (id = "new") => (await db.prisma.user.findUniqueOrThrow({ where: { id } })).emailVerified;

beforeEach(async () => {
  db = await createTestDb();
  mails = [];
  await signUp("new");
});
afterEach(() => db.cleanup());

describe("confirmEmail", () => {
  it("activates the account, once", async () => {
    await resend(T0);
    expect(mails[0].to).toBe("new@t.fr");
    expect(await confirmEmail(db.prisma, lastToken(), at(10))).toBe("confirmed");
    expect(await isVerified()).toBe(true);
    expect(await confirmEmail(db.prisma, lastToken(), at(20))).toBe("used");
  });

  it("stores no usable token", async () => {
    await resend(T0);
    expect(JSON.stringify(await db.prisma.emailVerificationToken.findMany())).not.toContain(lastToken());
  });

  it("tells an expired link from an invalid one", async () => {
    await resend(T0);
    expect(await confirmEmail(db.prisma, lastToken(), new Date(T0.getTime() + LINK_TTL_MS))).toBe("expired");
    expect(await confirmEmail(db.prisma, "nope", T0)).toBe("invalid");
    expect(await isVerified()).toBe(false);
  });

  it("refuses a link replaced by a newer one, which works", async () => {
    await resend(T0);
    const first = lastToken();
    await resend(at(61));
    expect(await confirmEmail(db.prisma, first, at(70))).toBe("replaced");
    expect(await isVerified()).toBe(false);
    expect(await confirmEmail(db.prisma, lastToken(), at(70))).toBe("confirmed");
  });

  it("gives two clicks at once a single confirmation", async () => {
    await resend(T0);
    const results = await Promise.all([1, 2].map(() => confirmEmail(db.prisma, lastToken(), at(5))));
    expect(results.sort()).toEqual(["confirmed", "used"]);
  });
});

describe("sendVerification", () => {
  it("waits a minute between two emails", async () => {
    expect(await resend(T0)).toEqual({ ok: true, retryIn: 60 });
    expect(await resend(at(20))).toEqual({ ok: false, reason: "limited", retryIn: 40 });
    expect((await resend(at(60))).ok).toBe(true);
    expect(mails).toHaveLength(2);
  });

  it("lets only one of two simultaneous requests through", async () => {
    const results = await Promise.all([resend(T0), resend(T0)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(mails).toHaveLength(1);
  });

  it("caps an account per hour", async () => {
    for (let i = 0; i < ACCOUNT_HOURLY_LIMIT; i++) expect((await resend(at(i * 60))).ok).toBe(true);
    expect(await resend(at(600))).toEqual({ ok: false, reason: "limited", retryIn: 3000 });
    expect((await resend(at(3600))).ok).toBe(true);
  });

  it("caps an IP per hour over every account, and forgets it after a day", async () => {
    for (let i = 0; i < IP_HOURLY_LIMIT; i++) {
      await signUp(`u${i}`);
      expect((await resend(at(i), { id: `u${i}`, ipHash: "ip" })).ok).toBe(true);
    }
    expect(await resend(at(60), { ipHash: "ip" })).toMatchObject({ ok: false, reason: "limited" });
    expect((await resend(at(60), { ipHash: "other" })).ok).toBe(true);
    await resend(at(25 * 3600), { ipHash: "ip" });
    expect(await db.prisma.emailSend.count()).toBe(1);
  });

  it("keeps the account and the previous link when an email can't leave, and allows another try at once", async () => {
    await resend(T0);
    const first = lastToken();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = async () => Promise.reject(new EmailError("http 500"));
    const res = await sendVerification(db.prisma, "new", { ipHash: null, send: failing, now: at(61) });
    expect(res).toEqual({ ok: false, reason: "send-failed", retryIn: 0 });
    expect(log.mock.calls.flat().join(" ")).toBe("[email] verification not sent: http 500");
    log.mockRestore();
    expect(await confirmEmail(db.prisma, first, at(62))).toBe("confirmed");
  });

  it("sends nothing to a verified account", async () => {
    await db.prisma.user.create({ data: { id: "old", email: "old@t.fr", passwordHash: "x" } });
    expect(await resend(T0, { id: "old" })).toEqual({ ok: false, reason: "verified" });
    expect(mails).toHaveLength(0);
  });

  it("never sends a real email from the tests", async () => {
    await expect(sendEmail({ to: "a@b.c", subject: "", html: "", text: "" })).rejects.toThrow(EmailError);
  });
});

describe("changePendingEmail", () => {
  const change = (email: string, now: Date) => changePendingEmail(db.prisma, "new", email, { ipHash: null, send, now });

  it("sends to the corrected address and kills the link sent to the wrong one", async () => {
    await resend(T0);
    const wrong = lastToken();
    expect((await change("right@t.fr", at(61))).ok).toBe(true);
    expect(mails.at(-1)!.to).toBe("right@t.fr");
    expect(await confirmEmail(db.prisma, wrong, at(62))).toBe("replaced");
    expect(await confirmEmail(db.prisma, lastToken(), at(62))).toBe("confirmed");
  });

  it("is held to the same delay, the address then unchanged", async () => {
    await resend(T0);
    expect(await change("right@t.fr", at(10))).toEqual({ ok: false, reason: "limited", retryIn: 50 });
    expect((await pendingEmailState(db.prisma, "new", null, at(10))).email).toBe("new@t.fr");
  });

  it("refuses a taken address, and a verified account", async () => {
    await signUp("other");
    expect(await change("other@t.fr", T0)).toEqual({ ok: false, reason: "taken" });
    expect(await change("Other@T.fr", T0)).toEqual({ ok: false, reason: "taken" });
    await db.prisma.user.update({ where: { id: "new" }, data: { emailVerified: true } });
    expect(await change("right@t.fr", T0)).toEqual({ ok: false, reason: "verified" });
    expect((await db.prisma.user.findUniqueOrThrow({ where: { id: "new" } })).email).toBe("new@t.fr");
  });
});

describe("ipHashOf", () => {
  const hash = (ip?: string) => ipHashOf(new Headers(ip ? { "x-forwarded-for": ip } : {}));
  it("counts an IPv6 network as one, and hides the address", () => {
    expect(hash("2001:db8:0:1::5")).toBe(hash("2001:db8:0:1:aaaa:bbbb:cccc:dddd"));
    expect(hash("2001:db8:0:1::5")).not.toBe(hash("2001:db8:0:2::5"));
    expect(hash("1.2.3.4, 10.0.0.1")).toBe(hash("1.2.3.4"));
    expect(hash("1.2.3.4")).not.toContain("1.2.3.4");
    expect(hash()).toBeNull();
  });

  it("counts an IPv4 the same written as IPv6, and every spelling of a /64", () => {
    expect(hash("::ffff:1.2.3.4")).toBe(hash("1.2.3.4"));
    expect(hash("::FFFF:1.2.3.4")).toBe(hash("1.2.3.4"));
    expect(hash("2001:0DB8:0000:0001:0:0:0:5")).toBe(hash("2001:db8:0:1::9"));
  });

  it("trusts Vercel's own header over the one a client or a proxy can set", () => {
    const both = (forwarded: string) => ipHashOf(new Headers({ "x-vercel-forwarded-for": "1.2.3.4", "x-forwarded-for": forwarded, "x-real-ip": forwarded }));
    expect(both("9.9.9.9")).toBe(hash("1.2.3.4"));
    expect(both("8.8.8.8")).toBe(hash("1.2.3.4"));
  });

  it("depends on the server's secret, and refuses to work without one", () => {
    const [ip, address] = [hash("1.2.3.4"), addressKey("a@t.fr")];
    expect(ip).not.toBe(createHash("sha256").update("ip:1.2.3.4").digest("hex"));
    expect(addressKey("  A@T.fr ")).toBe(address);
    vi.stubEnv("AUTH_SECRET", "another");
    expect(hash("1.2.3.4")).not.toBe(ip);
    expect(addressKey("a@t.fr")).not.toBe(address);
    vi.stubEnv("AUTH_SECRET", "");
    expect(() => hash("1.2.3.4")).toThrow("AUTH_SECRET");
    vi.unstubAllEnvs();
  });
});

describe("checkToken", () => {
  const token = { id: "new", email: "new@t.fr", emailPending: true };
  const find = (id: string) => db.prisma.user.findUnique({ where: { id } });

  it("opens the session once the address is confirmed, without signing in again", async () => {
    expect(await checkToken(token, find)).toEqual(token);
    await resend(T0);
    await confirmEmail(db.prisma, lastToken(), at(5));
    expect(await checkToken(token, find)).toEqual({ id: "new", email: "new@t.fr" });
  });

  it("signs out when the account is gone, never when the database doesn't answer", async () => {
    expect(await checkToken({ ...token, id: "gone" }, find)).toBeNull();
    const down = () => Promise.reject(new Error("down"));
    expect(await checkToken(token, down)).toEqual(token);
    expect(await checkToken({ id: "new" }, down)).toEqual({ id: "new" });
  });

  it("signs out sessions from before a password change, not those from before the check", async () => {
    expect(await checkToken({ id: "new" }, find)).toEqual({ id: "new" });
    await db.prisma.user.update({ where: { id: "new" }, data: { sessionVersion: 1 } });
    expect(await checkToken({ id: "new" }, find)).toBeNull();
    expect(await checkToken({ id: "new", sessionVersion: 1 }, find)).toEqual({ id: "new", sessionVersion: 1 });
  });
});
