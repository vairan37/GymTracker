import type { PrismaClient } from "@/generated/prisma";
import { addressKey } from "./emailLinks";
import { verifyPassword, type PasswordRefusal, type StrictSession } from "./password";

export type DeleteAccountResult = { ok: true; email: string; pushMessageIds: string[] } | PasswordRefusal;

class SignedOut extends Error {}

/**
 * Deletes the account and all its data, at once and for good: everything, or
 * nothing if one step fails. The images are left to deleteAccountFiles, which
 * the row kept here asks for.
 *
 * Others keep what they copied from its published exercises, without author.
 *
 * @throws When the database doesn't answer: nothing is deleted then.
 */
export async function deleteAccount(
  prisma: PrismaClient,
  session: StrictSession,
  password: string,
  now = new Date()
): Promise<DeleteAccountResult> {
  const checked = await verifyPassword(prisma, session, password, now);
  if (!checked.ok) return checked;
  const { userId, version } = session;
  try {
    const pushMessageIds = await prisma.$transaction(
      async (tx) => {
        // The session again: the password may have changed, or the account gone, meanwhile.
        const { count } = await tx.user.updateMany({
          where: { id: userId, sessionVersion: version },
          data: { sessionVersion: { increment: 1 } },
        });
        if (count !== 1) throw new SignedOut();
        const pending = await tx.pushSubscription.findMany({
          where: { userId, restMessageId: { not: null } },
          select: { restMessageId: true },
        });

        await tx.deletedAccount.create({ data: { id: userId, deletedAt: now } });
        // Tied to the address, not to the account.
        const byAddress = { where: { addressHash: addressKey(checked.email) } };
        await tx.passwordResetRequest.deleteMany(byAddress);
        await tx.loginAttempt.deleteMany(byAddress);
        // Before the exercises: one used in a session can't be deleted.
        await tx.workout.deleteMany({ where: { userId } });
        await tx.customExercise.deleteMany({ where: { ownerId: userId } });
        // Another account's session should never hold one of these; if one
        // does, it keeps it, hidden everywhere else and without owner.
        await tx.exercise.updateMany({
          where: { ownerId: userId, workoutExercises: { some: {} } },
          data: { ownerId: null, deletedAt: now },
        });
        await tx.exercise.deleteMany({ where: { ownerId: userId } });
        // The rest hangs on the account and goes with it.
        await tx.user.delete({ where: { id: userId } });
        return pending.flatMap((p) => p.restMessageId ?? []);
      },
      { timeout: 20_000 }
    );
    return { ok: true, email: checked.email, pushMessageIds };
  } catch (err) {
    if (err instanceof SignedOut) return { ok: false, reason: "signed-out" };
    throw err;
  }
}

/** Which of these accounts were deleted here. An id never seen is not one: it may come from another database. */
export async function deletedAmong(prisma: PrismaClient, ids: string[]): Promise<string[]> {
  const rows = await prisma.deletedAccount.findMany({ where: { id: { in: ids } }, select: { id: true } });
  return rows.map((r) => r.id);
}
