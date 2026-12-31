import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma";
import { passwordSchema } from "@/lib/password";
import { accountIdOf } from "./accountEmail";
import { addressKey } from "./emailLinks";

const WINDOW_MS = 15 * 60 * 1000;
export const MAX_ATTEMPTS = 5;

export const hashPassword = (password: string) => bcrypt.hash(password, 10);

// Of a random password nobody knows, at the cost hashPassword uses.
const NO_ACCOUNT_HASH = "$2b$10$1RiBbq7c96RclTFJv0VRP.Go8ECpmt6TX9siD.Oe6MCHw/Ra3lrFi";

const credentialsSchema = z.object({ email: z.string().email(), password: passwordSchema });

/**
 * The account these credentials open, or null. An address without an account
 * takes as long: a password is compared all the same. Counts nothing: signing
 * in goes through logIn.
 */
export async function checkCredentials(prisma: PrismaClient, credentials: unknown) {
  const parsed = credentialsSchema.safeParse(credentials);
  if (!parsed.success) return null;
  const id = await accountIdOf(prisma, parsed.data.email);
  // Looked up without an account too, to take as long.
  const user = await prisma.user.findUnique({ where: { id: id ?? "" } });
  const matches = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? NO_ACCOUNT_HASH);
  if (!user || !matches) return null;
  return { id: user.id, email: user.email, emailPending: !user.emailVerified, sessionVersion: user.sessionVersion };
}

/** The session's own account and version, checked again strictly by what can't be undone. */
export type StrictSession = { userId: string; version: number };

export type PasswordRefusal =
  | { ok: false; reason: "signed-out" | "wrong-password" }
  | { ok: false; reason: "limited"; retryIn: number };

/**
 * Checks the account's current password, at most MAX_ATTEMPTS wrong ones in
 * 15 minutes for everything that asks for it. A right one leaves its try
 * counted: the caller's change clears them.
 *
 * @throws When the database doesn't answer.
 */
export async function verifyPassword(
  prisma: PrismaClient,
  { userId, version }: StrictSession,
  password: string,
  now = new Date()
): Promise<{ ok: true; email: string } | PasswordRefusal> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, passwordHash: true, sessionVersion: true },
  });
  if (!user || user.sessionVersion !== version) return { ok: false, reason: "signed-out" };

  // Counted before the comparison, by a single statement: tries sent at
  // once can't slip past the limit.
  const since = new Date(now.getTime() - WINDOW_MS);
  await prisma.passwordAttempt.deleteMany({ where: { createdAt: { lte: since } } });
  const counted = await prisma.$executeRaw`
    INSERT INTO "PasswordAttempt" ("id", "userId", "createdAt")
    SELECT ${randomUUID()}, ${userId}, ${now}
    WHERE (SELECT COUNT(*) FROM "PasswordAttempt" WHERE "userId" = ${userId} AND "createdAt" > ${since}) < ${MAX_ATTEMPTS}`;
  if (counted === 0) {
    const oldest = await prisma.passwordAttempt.findFirst({
      where: { userId, createdAt: { gt: since } },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    });
    const end = (oldest?.createdAt ?? now).getTime() + WINDOW_MS;
    return { ok: false, reason: "limited", retryIn: Math.max(1, Math.ceil((end - now.getTime()) / 1000)) };
  }

  if (!(await bcrypt.compare(password, user.passwordHash))) return { ok: false, reason: "wrong-password" };
  return { ok: true, email: user.email };
}

/**
 * Replaces the password and signs every session of the account out (see
 * checkToken): the caller opens a new one for the device in use.
 *
 * @throws When the database doesn't answer: nothing has changed then.
 */
export async function changePassword(
  prisma: PrismaClient,
  session: StrictSession,
  { current, next }: { current: string; next: string },
  now = new Date()
): Promise<{ ok: true; email: string } | PasswordRefusal> {
  const checked = await verifyPassword(prisma, session, current, now);
  if (!checked.ok) return checked;
  const { userId, version } = session;

  const passwordHash = await hashPassword(next);
  const [changed] = await prisma.$transaction([
    // The version again: of two changes at once, only one goes through.
    prisma.user.updateMany({
      where: { id: userId, sessionVersion: version },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    }),
    prisma.passwordAttempt.deleteMany({ where: { userId } }),
    // This device signs in again right after: a stranger's tries mustn't stop it.
    prisma.loginAttempt.deleteMany({ where: { addressHash: addressKey(checked.email) } }),
    // A link asked for before the change must not undo it.
    prisma.passwordResetToken.updateMany({
      where: { userId, usedAt: null, supersededAt: null },
      data: { supersededAt: now },
    }),
  ]);
  return changed.count === 1 ? checked : { ok: false, reason: "signed-out" };
}
