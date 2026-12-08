import type { Prisma } from "@/generated/prisma";

/** The synced tables whose deletions travel to the devices (see src/lib/server/sync.ts). */
export type TombstoneEntity = "workout" | "workoutExercise" | "setLog";

type Tx = Pick<Prisma.TransactionClient, "tombstone">;

/**
 * Records deletions so the user's other devices drop the rows at their next
 * pull. Call it in the transaction that deletes the rows. Ids are the rows'
 * ids, clientIds for set logs. Deleting a child row with its parent (cascade)
 * needs no tombstone of its own: the devices drop the children with it.
 */
export async function recordTombstones(tx: Tx, userId: string, entity: TombstoneEntity, ids: readonly string[]) {
  if (ids.length === 0) return;
  // Deleted again (replayed request): only the newest deletion is kept.
  await tx.tombstone.deleteMany({ where: { entity, entityId: { in: [...ids] } } });
  await tx.tombstone.createMany({ data: ids.map((entityId) => ({ userId, entity, entityId })) });
}
