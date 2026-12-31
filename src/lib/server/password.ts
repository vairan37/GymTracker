import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma";
import { passwordSchema } from "@/lib/password";

const WINDOW_MS = 15 * 60 * 1000;
export const MAX_ATTEMPTS = 5;

export const hashPassword = (password: string) => bcrypt.hash(password, 10);

const credentialsSchema = z.object({ email: z.string().email(), password: passwordSchema });

/** Sign-in: the account these credentials open, or null. */
export async function checkCredentials(prisma: PrismaClient, credentials: unknown) {
  const parsed = credentialsSchema.safeParse(credentials);
  if (!parsed.success) return null;
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) return null;
  return { id: user.id, email: user.email, emailPending: !user.emailVerified, sessionVersion: user.sessionVersion };
}

export type ChangePasswordResult =
  | { ok: true; email: string }
  | { ok: false; reason: "signed-out" | "wrong-password" }
  | { ok: false; reason: "limited"; retryIn: number };

/**
 * Replaces the password and signs every session of the account out (see
 * checkToken): the caller opens a new one for the device in use. The session
 * is checked again here, strictly.
 *
 * @throws When the database doesn't answer: nothing has changed then.
 */
export async function changePassword(
  prisma: PrismaClient,
  session: { userId: string; version: number },
  { current, next }: { current: string; next: string },
  now = new Date()
): Promise<ChangePasswordResult> {
  const { userId, version } = session;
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

  if (!(await bcrypt.compare(current, user.passwordHash))) return { ok: false, reason: "wrong-password" };

  const passwordHash = await hashPassword(next);
  const [changed] = await prisma.$transaction([
    // The version again: of two changes at once, only one goes through.
    prisma.user.updateMany({
      where: { id: userId, sessionVersion: version },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    }),
    prisma.passwordAttempt.deleteMany({ where: { userId } }),
    // A link asked for before the change must not undo it.
    prisma.passwordResetToken.updateMany({
      where: { userId, usedAt: null, supersededAt: null },
      data: { supersededAt: now },
    }),
  ]);
  return changed.count === 1 ? { ok: true, email: user.email } : { ok: false, reason: "signed-out" };
}
