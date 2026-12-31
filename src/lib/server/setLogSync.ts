import { z } from "zod";
import { MAX_DISTANCE_KM, MAX_DURATION_SEC } from "@/lib/trackMode";
import type { PrismaClient } from "@/generated/prisma";
import { setTypeSchema } from "@/lib/sets";
import { recordTombstones } from "./tombstones";

export const SYNC_MAX_ROWS = 500;

/**
 * Keeps WorkoutExercise.lastSetAt (the "last time" lookup key) equal to its
 * newest set's createdAt — null once every set is deleted, so an emptied
 * exercise no longer counts as the last time. Computed in SQL, like the
 * migration's backfill, so every value has the same stored format.
 */
export async function refreshLastSetAt(
  tx: Pick<PrismaClient, "$executeRaw">,
  workoutExerciseId: string
) {
  await tx.$executeRaw`
    UPDATE "WorkoutExercise"
    SET "lastSetAt" = (SELECT MAX("createdAt") FROM "SetLog" WHERE "workoutExerciseId" = ${workoutExerciseId})
    WHERE "id" = ${workoutExerciseId}`;
}

/** What went wrong, without the row's values (Prisma prints them in its messages). */
export function errorName(err: unknown): string {
  if (!(err instanceof Error)) return "unknown";
  return "code" in err ? `${err.name} ${String(err.code)}` : err.name;
}

export const syncedSetLogSchema = z.object({
  clientId: z.string().min(1),
  workoutExerciseId: z.string().min(1),
  setNumber: z.number().int().min(1),
  // Defaults keep clients from before drop sets (still cached by the
  // service worker) syncing normal sets exactly as they used to.
  setType: setTypeSchema.default("normal"),
  dropIndex: z.number().int().min(0).default(0),
  unilateral: z.boolean().default(false),
  reps: z.number().min(0).nullable(),
  weight: z.number().min(0).max(999).nullable(),
  repsRight: z.number().min(0).nullable().default(null),
  weightRight: z.number().min(0).max(999).nullable().default(null),
  rpe: z.number().min(0).max(10).nullable(),
  note: z.string().max(500).nullable(),
  durationSec: z.number().int().min(0).max(MAX_DURATION_SEC).nullable().default(null),
  distanceKm: z.number().min(0).max(MAX_DISTANCE_KM).nullable().default(null),
  createdAt: z.string().datetime(),
  // Device time of the edit, for "last write wins" (/api/sync). Absent from
  // the old /api/set-logs/sync clients: their edits always apply.
  clientUpdatedAt: z.string().datetime({ offset: true }).optional(),
});

export const syncPayloadSchema = z
  .object({
    setLogs: z.array(syncedSetLogSchema).default([]),
    deleted: z
      .array(z.object({ clientId: z.string().min(1), workoutExerciseId: z.string().min(1) }))
      .default([]),
  })
  .refine((p) => p.setLogs.length + p.deleted.length <= SYNC_MAX_ROWS, "too many rows");

export type SyncPayload = z.infer<typeof syncPayloadSchema>;
type SyncedSetLog = SyncPayload["setLogs"][number];

/**
 * Applies a sync batch. Each workout exercise is written in its own
 * transaction — deletions, renumbering and every step of a set land
 * together or not at all; a group that fails stays queued client-side
 * without blocking the others.
 *
 * Upserts on clientId (minted on the device before any network write), so
 * replaying a batch after a reconnect is idempotent.
 */
export async function applySetLogSync(
  prisma: PrismaClient,
  userId: string,
  payload: SyncPayload
): Promise<{ syncedClientIds: string[]; staleClientIds: string[] }> {
  const byExercise = new Map<string, { upserts: SyncedSetLog[]; deletes: string[] }>();
  const groupFor = (id: string) => {
    let g = byExercise.get(id);
    if (!g) byExercise.set(id, (g = { upserts: [], deletes: [] }));
    return g;
  };
  for (const log of payload.setLogs) groupFor(log.workoutExerciseId).upserts.push(log);
  for (const d of payload.deleted) groupFor(d.workoutExerciseId).deletes.push(d.clientId);

  const owned = await prisma.workoutExercise.findMany({
    where: { id: { in: [...byExercise.keys()] }, workout: { userId } },
    select: { id: true },
  });
  const ownedIds = new Set(owned.map((we) => we.id));

  // Deleted already (on another device): a deletion wins over any edit.
  const buried = new Set(
    (
      await prisma.tombstone.findMany({
        where: { entity: "setLog", entityId: { in: payload.setLogs.map((l) => l.clientId) } },
        select: { entityId: true },
      })
    ).map((t) => t.entityId)
  );
  const staleClientIds: string[] = [];

  const syncedClientIds: string[] = [];
  for (const [workoutExerciseId, group] of byExercise) {
    const { deletes } = group;
    syncedClientIds.push(...group.upserts.filter((u) => buried.has(u.clientId)).map((u) => u.clientId));
    let upserts = group.upserts.filter((u) => !buried.has(u.clientId));
    let groupStale: string[] = [];
    if (!ownedIds.has(workoutExerciseId)) {
      // Removed from the workout (its sets went with it) or not this
      // user's: nothing to delete, so acknowledge the deletions. Upserts
      // stay queued, as before.
      syncedClientIds.push(...deletes);
      continue;
    }
    try {
      await prisma.$transaction(async (tx) => {
        if (deletes.length > 0) {
          const gone = await tx.setLog.findMany({
            where: { workoutExerciseId, clientId: { in: deletes } },
            select: { clientId: true },
          });
          await tx.setLog.deleteMany({ where: { workoutExerciseId, clientId: { in: deletes } } });
          await recordTombstones(tx, userId, "setLog", gone.map((g) => g.clientId));
        }

        // Park incoming rows that already exist on negative numbers first,
        // so renumbering (e.g. 3 → 2 after deleting set 2) never trips the
        // (workoutExercise, setNumber, dropIndex) unique index midway.
        // Last write wins: an edit older than the stored one is dropped
        // (acknowledged, the device gets the stored row back in its pull).
        const stored = await tx.setLog.findMany({
          where: { workoutExerciseId, clientId: { in: upserts.map((u) => u.clientId) } },
          select: { clientId: true, clientUpdatedAt: true },
        });
        const storedAt = new Map(stored.map((r) => [r.clientId, r.clientUpdatedAt]));
        const stale = upserts.filter((u) => {
          const at = storedAt.get(u.clientId);
          return at != null && u.clientUpdatedAt != null && at > new Date(u.clientUpdatedAt);
        });
        groupStale = stale.map((u) => u.clientId);
        upserts = upserts.filter((u) => !stale.includes(u));
        const incomingIds = upserts.map((u) => u.clientId);
        const existing = stored.filter((r) => incomingIds.includes(r.clientId));
        for (const [i, row] of existing.entries()) {
          await tx.setLog.update({ where: { clientId: row.clientId }, data: { setNumber: -(i + 1) } });
        }

        for (const log of upserts) {
          // A slot still held by a row this batch doesn't know about (written
          // by another device, or an old client numbering by count) — move
          // that whole set to the end rather than lose either one.
          const occupant = await tx.setLog.findUnique({
            where: {
              workoutExerciseId_setNumber_dropIndex: {
                workoutExerciseId,
                setNumber: log.setNumber,
                dropIndex: log.dropIndex,
              },
            },
            select: { clientId: true },
          });
          if (occupant && occupant.clientId !== log.clientId) {
            const last = await tx.setLog.aggregate({ where: { workoutExerciseId }, _max: { setNumber: true } });
            await tx.setLog.updateMany({
              where: { workoutExerciseId, setNumber: log.setNumber, clientId: { notIn: incomingIds } },
              data: { setNumber: Math.max(last._max.setNumber ?? 0, log.setNumber) + 1 },
            });
          }

          const values = {
            setNumber: log.setNumber,
            setType: log.setType,
            dropIndex: log.dropIndex,
            unilateral: log.unilateral,
            reps: log.reps,
            weight: log.weight,
            // A bilateral row never keeps right-side values.
            repsRight: log.unilateral ? log.repsRight : null,
            weightRight: log.unilateral ? log.weightRight : null,
            rpe: log.rpe,
            note: log.note,
            durationSec: log.durationSec,
            distanceKm: log.distanceKm,
            ...(log.clientUpdatedAt ? { clientUpdatedAt: new Date(log.clientUpdatedAt) } : {}),
          };
          await tx.setLog.upsert({
            where: { clientId: log.clientId },
            create: { ...values, clientId: log.clientId, workoutExerciseId, createdAt: new Date(log.createdAt) },
            update: values,
          });
        }

        await refreshLastSetAt(tx, workoutExerciseId);
      });
      syncedClientIds.push(...deletes, ...upserts.map((u) => u.clientId), ...groupStale);
      staleClientIds.push(...groupStale);
    } catch (err) {
      console.error("[sync] sets not saved", { workoutExerciseId, error: errorName(err) });
      // Left out of syncedClientIds: the client keeps the group queued.
    }
  }

  return { syncedClientIds, staleClientIds };
}
