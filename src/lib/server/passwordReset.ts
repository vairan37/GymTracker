import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma";
import { accountIdOf } from "./accountEmail";
import { EmailError, sendEmail, type SendEmail } from "./email";
import { addressKey, hashToken, newToken } from "./emailLinks";
import { hashPassword } from "./password";
import { passwordChangedEmail, resetEmail } from "./passwordEmails";
import { callbackBaseUrl } from "./pushTiming";

/**
 * Forgotten password: the emailed links and the limits on asking for them.
 * Asking changes nothing on the account. Nothing here logs a link or an
 * address.
 */

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
export const RESET_TTL_MS = HOUR_MS;
export const RESET_COOLDOWN_MS = 60 * 1000;
export const RESET_ADDRESS_LIMIT = 5;
export const RESET_IP_LIMIT = 10;
/** Spent links are kept this long, to tell what happened to them. */
const SPENT_LINK_MS = 30 * DAY_MS;

const errorName = (err: unknown) =>
  err instanceof EmailError ? err.reason : err instanceof Error ? err.name : "unknown";

export type Booking = { id: string; sends: boolean };

/**
 * Counts a request, whether the address has an account or not. A single
 * statement checks and counts, so requests at once can't slip past a limit.
 *
 * A request over the address's limit is recorded too, as one that sends
 * nothing: it counts for the IP and costs the same queries, so the caller
 * can't tell that someone else asked for this address.
 *
 * @returns null when the IP is over its limit.
 */
export async function bookReset(
  prisma: PrismaClient,
  { email, ipHash }: { email: string; ipHash: string | null },
  now = new Date()
): Promise<Booking | null> {
  await prisma.passwordResetRequest.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - DAY_MS) } } });
  const id = randomUUID();
  const address = addressKey(email);
  const cooldown = new Date(now.getTime() - RESET_COOLDOWN_MS);
  const hour = new Date(now.getTime() - HOUR_MS);
  const rows = await prisma.$queryRaw<{ sends: unknown }[]>`
    INSERT INTO "PasswordResetRequest" ("id", "addressHash", "ipHash", "createdAt", "sends")
    SELECT ${id}, ${address}, ${ipHash}, ${now},
      NOT EXISTS (SELECT 1 FROM "PasswordResetRequest" WHERE "addressHash" = ${address} AND "sends" AND "createdAt" > ${cooldown})
      AND (SELECT COUNT(*) FROM "PasswordResetRequest" WHERE "addressHash" = ${address} AND "sends" AND "createdAt" > ${hour}) < ${RESET_ADDRESS_LIMIT}
    WHERE (SELECT COUNT(*) FROM "PasswordResetRequest" WHERE "ipHash" = ${ipHash} AND "createdAt" > ${hour}) < ${RESET_IP_LIMIT}
    RETURNING "sends"`;
  return rows.length === 1 ? { id, sends: Boolean(rows[0].sends) } : null;
}

/** Seconds before the IP can ask again; with an address, before that one can too. */
export async function resetRetryIn(
  prisma: PrismaClient,
  { email, ipHash }: { email?: string; ipHash: string | null },
  now = new Date()
): Promise<number> {
  const since = { gt: new Date(now.getTime() - HOUR_MS) };
  const newest = { orderBy: { createdAt: "desc" }, select: { createdAt: true } } as const;
  const [address, ip] = await Promise.all([
    email
      ? prisma.passwordResetRequest.findMany({
          where: { addressHash: addressKey(email), sends: true, createdAt: since },
          take: RESET_ADDRESS_LIMIT,
          ...newest,
        })
      : [],
    ipHash
      ? prisma.passwordResetRequest.findMany({ where: { ipHash, createdAt: since }, take: RESET_IP_LIMIT, ...newest })
      : [],
  ]);
  const ends = [
    address[0] && address[0].createdAt.getTime() + RESET_COOLDOWN_MS,
    address.length === RESET_ADDRESS_LIMIT && address[RESET_ADDRESS_LIMIT - 1].createdAt.getTime() + HOUR_MS,
    ip.length === RESET_IP_LIMIT && ip[RESET_IP_LIMIT - 1].createdAt.getTime() + HOUR_MS,
  ].map((end) => end || 0);
  return Math.max(1, Math.ceil((Math.max(...ends) - now.getTime()) / 1000));
}

type SendOptions = { send?: SendEmail; now?: Date };

/**
 * Sends a new link to the account's address; the one before stops working
 * once it has left. If it can't leave, that is logged, the older link still
 * works and the address can ask again at once.
 */
async function sendResetLink(
  prisma: PrismaClient,
  user: { id: string; email: string },
  booking: Booking,
  { send = sendEmail, now = new Date() }: SendOptions
): Promise<boolean> {
  const token = newToken();
  const { id } = await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      email: user.email,
      tokenHash: hashToken(token),
      createdAt: now,
      expiresAt: new Date(now.getTime() + RESET_TTL_MS),
    },
    select: { id: true },
  });
  try {
    // After the "#": never sent to a server, so in no access log.
    const base = callbackBaseUrl() ?? "http://localhost:3000";
    await send(resetEmail(user.email, `${base}/reset-password#${token}`));
  } catch (err) {
    console.error("[password] reset email not sent:", errorName(err));
    await prisma.$transaction([
      prisma.passwordResetToken.deleteMany({ where: { id } }),
      prisma.passwordResetRequest.updateMany({ where: { id: booking.id }, data: { sends: false } }),
    ]);
    return false;
  }
  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({
      where: { userId: user.id, id: { not: id }, usedAt: null, supersededAt: null },
      data: { supersededAt: now },
    }),
    prisma.passwordResetToken.deleteMany({
      where: { userId: user.id, expiresAt: { lt: new Date(now.getTime() - SPENT_LINK_MS) } },
    }),
  ]);
  return true;
}

/**
 * From the login page, once the answer has left: how long this takes, or
 * whether it works, tells the caller nothing. Never throws; failures are
 * logged only.
 */
export async function sendResetToAddress(
  prisma: PrismaClient,
  email: string,
  booking: Booking,
  options: SendOptions = {}
): Promise<void> {
  if (!booking.sends) return;
  try {
    const id = await accountIdOf(prisma, email);
    const user = id && (await prisma.user.findUnique({ where: { id }, select: { id: true, email: true } }));
    if (user) await sendResetLink(prisma, user, booking, options);
  } catch (err) {
    console.error("[password] reset request failed:", errorName(err));
  }
}

export type AccountResetResult =
  | { ok: true; retryIn: number }
  | { ok: false; reason: "limited" | "send-failed"; retryIn: number };

/** From the settings: to the account's own address, and the outcome is told. Null when the account is gone. */
export async function sendResetToAccount(
  prisma: PrismaClient,
  userId: string,
  { ipHash, ...options }: SendOptions & { ipHash: string | null }
): Promise<AccountResetResult | null> {
  const now = options.now ?? new Date();
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } });
  if (!user) return null;
  const booking = await bookReset(prisma, { email: user.email, ipHash }, now);
  if (!booking?.sends) {
    return { ok: false, reason: "limited", retryIn: await resetRetryIn(prisma, { email: user.email, ipHash }, now) };
  }
  const sent = await sendResetLink(prisma, user, booking, { ...options, now });
  return sent ? { ok: true, retryIn: RESET_COOLDOWN_MS / 1000 } : { ok: false, reason: "send-failed", retryIn: 0 };
}

export type DeadLink = "used" | "replaced" | "expired" | "invalid";
export type LinkState = { state: "valid"; id: string; userId: string; email: string } | { state: DeadLink };

/** What a link is worth. Only reads: opening a link uses nothing up. */
export async function checkResetLink(prisma: PrismaClient, token: string, now = new Date()): Promise<LinkState> {
  const row = await prisma.passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { email: true } } },
  });
  if (!row) return { state: "invalid" };
  if (row.usedAt) return { state: "used" };
  // By a newer link, a password changed from the settings, or another address.
  if (row.supersededAt || row.email !== row.user.email) return { state: "replaced" };
  if (row.expiresAt <= now) return { state: "expired" };
  return { state: "valid", id: row.id, userId: row.userId, email: row.email };
}

/**
 * Gives the link's account its new password and signs all its sessions out.
 * Works once. The link reached the address: that confirms it too.
 */
export async function resetPassword(
  prisma: PrismaClient,
  { token, next }: { token: string; next: string },
  now = new Date()
): Promise<{ state: "changed"; userId: string; email: string } | { state: DeadLink }> {
  const link = await checkResetLink(prisma, token, now);
  if (link.state !== "valid") return link;
  const { id, userId, email } = link;

  const passwordHash = await hashPassword(next);
  const live = { id, usedAt: null, supersededAt: null };
  const [changed] = await prisma.$transaction([
    // The account first, while the link is unused: of two sends at once, the second finds it spent.
    prisma.user.updateMany({
      where: { id: userId, email, passwordResetTokens: { some: live } },
      data: { passwordHash, sessionVersion: { increment: 1 }, emailVerified: true },
    }),
    prisma.passwordResetToken.updateMany({ where: live, data: { usedAt: now } }),
    prisma.passwordAttempt.deleteMany({ where: { userId } }),
    prisma.loginAttempt.deleteMany({ where: { addressHash: addressKey(email) } }),
  ]);
  if (changed.count === 1) return { state: "changed", userId, email };
  const after = await checkResetLink(prisma, token, now);
  return { state: after.state === "valid" ? "invalid" : after.state };
}

/** Tells the owner their password was changed. The change stands even if this doesn't leave. */
export async function notifyPasswordChanged(email: string, send: SendEmail = sendEmail): Promise<void> {
  try {
    await send(passwordChangedEmail(email));
  } catch (err) {
    console.error("[password] change notice not sent:", errorName(err));
  }
}
