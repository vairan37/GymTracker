import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@/generated/prisma";
import { isAdminEmail, isAdminEmailVariant } from "@/lib/admin";
import { EmailError, sendEmail, type SendEmail } from "./email";
import { callbackBaseUrl } from "./pushTiming";
import { verificationEmail } from "./verificationEmail";

/**
 * Email confirmation at signup: the links, the limits on sending them, and
 * the change of a mistyped address. Nothing here logs a link or an address.
 */

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
export const LINK_TTL_MS = DAY_MS;
export const COOLDOWN_MS = 60 * 1000;
export const ACCOUNT_HOURLY_LIMIT = 5;
export const IP_HOURLY_LIMIT = 10;
/** Spent links are kept this long, to tell what happened to them. */
const SPENT_LINK_MS = 30 * DAY_MS;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** An IPv6 user owns a whole /64: the address is cut to it, else each one would count apart. */
function ipKey(ip: string): string {
  if (!ip.includes(":") || ip.startsWith("::ffff:")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const missing = ip.includes("::") ? 8 - left.length - right.length : 0;
  return [...left, ...Array<string>(Math.max(0, missing)).fill("0"), ...right]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ""))
    .join(":");
}

/**
 * The caller's IP, hashed with the app's secret, or null when unknown (on a
 * computer). Vercel sets the header itself, over anything the client sends.
 */
export function ipHashOf(headers: Headers): string | null {
  const ip = headers.get("x-forwarded-for")?.split(",")[0].trim();
  if (!ip) return null;
  return createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`ip:${ipKey(ip)}`).digest("hex");
}

/** Seconds before another email can go out, 0 when it can now. */
export async function retryIn(
  prisma: PrismaClient,
  userId: string,
  ipHash: string | null,
  now = new Date()
): Promise<number> {
  const since = { gt: new Date(now.getTime() - HOUR_MS) };
  const newest = { orderBy: { createdAt: "desc" }, select: { createdAt: true } } as const;
  const [account, ip] = await Promise.all([
    prisma.emailSend.findMany({ where: { userId, createdAt: since }, take: ACCOUNT_HOURLY_LIMIT, ...newest }),
    ipHash
      ? prisma.emailSend.findMany({ where: { ipHash, createdAt: since }, take: IP_HOURLY_LIMIT, ...newest })
      : [],
  ]);
  const ends = [
    account[0] && account[0].createdAt.getTime() + COOLDOWN_MS,
    account.length === ACCOUNT_HOURLY_LIMIT && account[ACCOUNT_HOURLY_LIMIT - 1].createdAt.getTime() + HOUR_MS,
    ip.length === IP_HOURLY_LIMIT && ip[IP_HOURLY_LIMIT - 1].createdAt.getTime() + HOUR_MS,
  ].map((end) => end || 0);
  return Math.max(0, Math.ceil((Math.max(...ends) - now.getTime()) / 1000));
}

/**
 * Books a send, or returns null over a limit. A single statement checks and
 * books, so two requests at once can't both pass.
 */
async function bookSend(prisma: PrismaClient, userId: string, ipHash: string | null, now: Date): Promise<string | null> {
  await prisma.emailSend.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - DAY_MS) } } });
  const id = randomUUID();
  const cooldown = new Date(now.getTime() - COOLDOWN_MS);
  const hour = new Date(now.getTime() - HOUR_MS);
  const booked = await prisma.$executeRaw`
    INSERT INTO "EmailSend" ("id", "userId", "ipHash", "createdAt")
    SELECT ${id}, ${userId}, ${ipHash}, ${now}
    WHERE NOT EXISTS (SELECT 1 FROM "EmailSend" WHERE "userId" = ${userId} AND "createdAt" > ${cooldown})
      AND (SELECT COUNT(*) FROM "EmailSend" WHERE "userId" = ${userId} AND "createdAt" > ${hour}) < ${ACCOUNT_HOURLY_LIMIT}
      AND (SELECT COUNT(*) FROM "EmailSend" WHERE "ipHash" = ${ipHash} AND "createdAt" > ${hour}) < ${IP_HOURLY_LIMIT}`;
  return booked === 1 ? id : null;
}

export type SendResult =
  | { ok: true; retryIn: number }
  | { ok: false; reason: "verified" }
  | { ok: false; reason: "limited" | "send-failed"; retryIn: number };

type SendContext = { ipHash: string | null; send?: SendEmail; now?: Date };

/**
 * Sends a new link to the account's address; the links before it stop
 * working once it has left. If it can't leave, they still work, and the try
 * doesn't count towards the limits.
 */
export async function sendVerification(
  prisma: PrismaClient,
  userId: string,
  { ipHash, send = sendEmail, now = new Date() }: SendContext
): Promise<SendResult> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, emailVerified: true } });
  if (!user || user.emailVerified) return { ok: false, reason: "verified" };

  const booking = await bookSend(prisma, userId, ipHash, now);
  if (!booking) return { ok: false, reason: "limited", retryIn: await retryIn(prisma, userId, ipHash, now) };

  const token = randomBytes(32).toString("base64url");
  const { id } = await prisma.emailVerificationToken.create({
    data: {
      userId,
      email: user.email,
      tokenHash: hashToken(token),
      createdAt: now,
      expiresAt: new Date(now.getTime() + LINK_TTL_MS),
    },
    select: { id: true },
  });
  try {
    // After the "#": never sent to a server, so in no access log.
    const base = callbackBaseUrl() ?? "http://localhost:3000";
    await send(verificationEmail(user.email, `${base}/confirm-email#${token}`));
  } catch (err) {
    console.error("[email] verification not sent:", err instanceof EmailError ? err.reason : "unknown");
    await prisma.$transaction([
      prisma.emailVerificationToken.deleteMany({ where: { id } }),
      prisma.emailSend.deleteMany({ where: { id: booking } }),
    ]);
    return { ok: false, reason: "send-failed", retryIn: 0 };
  }
  await prisma.$transaction([
    prisma.emailVerificationToken.updateMany({
      where: { userId, id: { not: id }, usedAt: null, supersededAt: null },
      data: { supersededAt: now },
    }),
    prisma.emailVerificationToken.deleteMany({
      where: { userId, expiresAt: { lt: new Date(now.getTime() - SPENT_LINK_MS) } },
    }),
  ]);
  return { ok: true, retryIn: COOLDOWN_MS / 1000 };
}

export type ConfirmResult = "confirmed" | "used" | "replaced" | "expired" | "invalid";

/** Confirms the address a link was sent to. Works once. */
export async function confirmEmail(prisma: PrismaClient, token: string, now = new Date()): Promise<ConfirmResult> {
  const row = await prisma.emailVerificationToken.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { select: { email: true, emailVerified: true } } },
  });
  if (!row) return "invalid";
  // Confirmed already, by this link or another one: nothing left to do.
  if (row.usedAt || row.user.emailVerified) return "used";
  if (row.supersededAt || row.email !== row.user.email) return "replaced";
  if (row.expiresAt <= now) return "expired";

  // Both or neither; the conditions again, for two clicks or an address changed meanwhile.
  const [used] = await prisma.$transaction([
    prisma.emailVerificationToken.updateMany({
      where: { id: row.id, usedAt: null, supersededAt: null, user: { email: row.email } },
      data: { usedAt: now },
    }),
    prisma.user.updateMany({
      where: { id: row.userId, email: row.email, emailVerificationTokens: { some: { id: row.id, usedAt: { not: null } } } },
      data: { emailVerified: true },
    }),
  ]);
  if (used.count === 1) return "confirmed";
  const after = await prisma.user.findUnique({ where: { id: row.userId }, select: { emailVerified: true } });
  return after?.emailVerified ? "used" : "replaced";
}

/** An address signup must refuse: taken, or the admin's in another case. */
export async function isEmailTaken(prisma: PrismaClient, email: string, exceptUserId?: string): Promise<boolean> {
  // Emails are unique case-sensitively only: without this, "Admin@x.com"
  // could sign up next to the admin's "admin@x.com". The exact address goes
  // through the usual uniqueness check.
  if (isAdminEmailVariant(email) && !isAdminEmail(email)) return true;
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  return existing != null && existing.id !== exceptUserId;
}

/**
 * Corrects the address of an account still waiting for its confirmation. The
 * links sent to the old one stop working at once. Refused over the limits,
 * the address then unchanged: no one gets an email they can't be sent.
 */
export async function changePendingEmail(
  prisma: PrismaClient,
  userId: string,
  email: string,
  context: SendContext
): Promise<SendResult | { ok: false; reason: "taken" }> {
  const now = context.now ?? new Date();
  if (await isEmailTaken(prisma, email, userId)) return { ok: false, reason: "taken" };
  const wait = await retryIn(prisma, userId, context.ipHash, now);
  if (wait > 0) return { ok: false, reason: "limited", retryIn: wait };
  try {
    const [changed] = await prisma.$transaction([
      prisma.user.updateMany({ where: { id: userId, emailVerified: false }, data: { email } }),
      prisma.emailVerificationToken.updateMany({
        where: { userId, email: { not: email }, usedAt: null, supersededAt: null },
        data: { supersededAt: now },
      }),
    ]);
    if (changed.count === 0) return { ok: false, reason: "verified" };
  } catch (err) {
    // Taken in between.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { ok: false, reason: "taken" };
    throw err;
  }
  return sendVerification(prisma, userId, { ...context, now });
}

/** What the waiting screen shows. */
export async function pendingEmailState(prisma: PrismaClient, userId: string, ipHash: string | null, now = new Date()) {
  const [user, link, wait] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
    prisma.emailVerificationToken.findFirst({
      where: { userId, usedAt: null, supersededAt: null, expiresAt: { gt: now } },
      select: { id: true },
    }),
    retryIn(prisma, userId, ipHash, now),
  ]);
  return { email: user?.email ?? "", linkSent: link != null, retryIn: wait };
}
