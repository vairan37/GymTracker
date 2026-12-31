import type { PrismaClient } from "@/generated/prisma";
import { parseSetType } from "@/lib/sets";
import { parseTrackMode } from "@/lib/trackMode";
import { secondaryMusclesOf } from "@/lib/templates";
import {
  opKey,
  type SyncOp,
  type SyncRequest,
  type SyncResponse,
  type SyncedExercise,
  type SyncedExerciseNote,
  type SyncedSetLog,
  type SyncedWorkout,
  type SyncedWorkoutExercise,
} from "@/lib/sync/protocol";
import { applySetLogSync, errorName } from "./setLogSync";
import { recordTombstones, type TombstoneEntity } from "./tombstones";

/**
 * The pull cursor handed back is this much before the server time of the
 * pull: a write stamped just before the pull but committed just after it is
 * fetched by the next pull instead of being skipped. Re-fetching a row is
 * harmless (the device overwrites it, unless it has a pending edit).
 */
export const CURSOR_OVERLAP_MS = 30_000;

type OpOf<K extends SyncOp["kind"]> = Extract<SyncOp, { kind: K }>;

const newer = (stored: Date | null, incoming: string) => stored != null && stored > new Date(incoming);

/**
 * Applies the device's outbox, then reads what changed since its cursor.
 * Every query is scoped to `userId`.
 *
 * @param userId - The session's user; never the one in the request body.
 * @param request - The device's pending ops and its cursor: `since: null`
 *   asks for everything (first sync, or after a local schema change).
 * @param now - Server clock, injectable so tests can pin the cursor.
 * @returns The changes to apply on the device, or `null` when `userId` no
 *   longer exists in the database (deleted account, or a session from another
 *   database): the route answers 401 and the app shows « Session expirée ».
 */
export async function runSync(
  prisma: PrismaClient,
  userId: string,
  request: SyncRequest,
  now: () => Date = () => new Date()
): Promise<SyncResponse | null> {
  const prefs = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, units: true, weeklyGoal: true, bodyWeightKg: true, weightStepKg: true, restSeconds: true },
  });
  if (!prefs) return null;

  const acked: string[] = [];
  // Rows whose stored version beat the device's edit: sent back even if older than the cursor.
  const force: Force = {
    workout: new Set<string>(),
    workoutExercise: new Set<string>(),
    setLog: new Set<string>(),
    exerciseNote: new Set<string>(),
  };
  const ops = request.ops;
  const ofKind = <K extends SyncOp["kind"]>(kind: K) => ops.filter((o): o is OpOf<K> => o.kind === kind);

  // One op that fails to save stays queued on the device, the others go on.
  const apply = async (op: SyncOp, save: () => Promise<boolean | void>) => {
    try {
      if ((await save()) !== false) acked.push(opKey(op));
    } catch (err) {
      console.error("[sync] op not saved", { key: opKey(op), error: errorName(err) });
    }
  };

  // Deleted on another device: the op itself, or the parent it hangs on.
  // (Notes have no tombstones: clearing one is a put of "".)
  const buried = await tombstoned(prisma, [
    ...ops.filter((o) => o.kind !== "exerciseNote.put").map((o): [TombstoneEntity, string] => [o.kind.split(".")[0] as TombstoneEntity, o.id]),
    ...ofKind("workoutExercise.put").map((o): [TombstoneEntity, string] => ["workout", o.data.workoutId]),
    ...ofKind("setLog.put").map((o): [TombstoneEntity, string] => ["workoutExercise", o.data.workoutExerciseId]),
  ]);

  // 1. Workouts, then their exercises: a set can only hang on a stored workout exercise.
  for (const op of ofKind("workout.put")) {
    if (buried.has(opKey(op))) {
      acked.push(opKey(op));
      continue;
    }
    await apply(op, () => putWorkout(prisma, userId, op, force.workout));
  }
  for (const op of ofKind("workoutExercise.put")) {
    if (buried.has(opKey(op))) {
      acked.push(opKey(op));
      continue;
    }
    await apply(op, () => putWorkoutExercise(prisma, userId, op, force.workoutExercise, buried));
  }

  // 2. Sets, grouped by workout exercise (renumbering lands in one transaction).
  const setPuts = ofKind("setLog.put");
  const setDeletes = ofKind("setLog.delete");
  if (setPuts.length + setDeletes.length > 0) {
    const { syncedClientIds, staleClientIds } = await applySetLogSync(prisma, userId, {
      setLogs: setPuts.map((op) => ({
        ...op.data,
        durationSec: op.data.durationSec ?? null,
        distanceKm: op.data.distanceKm ?? null,
        clientId: op.id,
        clientUpdatedAt: op.clientUpdatedAt,
      })),
      deleted: setDeletes.map((op) => ({ clientId: op.id, workoutExerciseId: op.workoutExerciseId })),
    });
    for (const clientId of syncedClientIds) acked.push(`setLog:${clientId}`);
    for (const clientId of staleClientIds) force.setLog.add(clientId);
    // A set whose workout exercise is gone for good: dropped with it.
    for (const op of setPuts) {
      if (!syncedClientIds.includes(op.id) && buried.has(`workoutExercise:${op.data.workoutExerciseId}`)) {
        acked.push(opKey(op));
      }
    }
  }

  // Notes: on their own, keyed by exercise.
  for (const op of ofKind("exerciseNote.put")) {
    await apply(op, async () => void (await putExerciseNote(prisma, userId, op, force.exerciseNote)));
  }

  // 3. Deletions of workout exercises, then workouts (a deletion always wins).
  for (const op of ofKind("workoutExercise.delete")) {
    await apply(op, () =>
      prisma.$transaction(async (tx) => {
      const { count } = await tx.workoutExercise.deleteMany({ where: { id: op.id, workout: { userId } } });
      if (count > 0) await recordTombstones(tx, userId, "workoutExercise", [op.id]);
      })
    );
  }
  for (const op of ofKind("workout.delete")) {
    await apply(op, () =>
      prisma.$transaction(async (tx) => {
      const { count } = await tx.workout.deleteMany({ where: { id: op.id, userId } });
      if (count > 0) await recordTombstones(tx, userId, "workout", [op.id]);
      })
    );
  }

  // 4. Pull. The server time is read after the writes above, so they're included.
  const pulledAt = now();
  const pulled = await pull(prisma, userId, request.since ? new Date(request.since) : null, force);
  return {
    userId,
    acked,
    cursor: new Date(pulledAt.getTime() - CURSOR_OVERLAP_MS).toISOString(),
    full: request.since === null,
    ...pulled,
    prefs,
  };
}

/** opKeys ("workout:id"…) that have a tombstone. */
async function tombstoned(prisma: PrismaClient, keys: [TombstoneEntity, string][]) {
  if (keys.length === 0) return new Set<string>();
  return new Set(
    (
      await prisma.tombstone.findMany({
        where: { entityId: { in: [...new Set(keys.map(([, id]) => id))] } },
        select: { entity: true, entityId: true },
      })
    ).map((t) => `${t.entity}:${t.entityId}`)
  );
}

async function putWorkout(prisma: PrismaClient, userId: string, op: OpOf<"workout.put">, force: Set<string>) {
  const stored = await prisma.workout.findUnique({ where: { id: op.id }, select: { userId: true, clientUpdatedAt: true } });
  if (stored && stored.userId !== userId) return true; // another account's id: never written, dropped
  if (stored && newer(stored.clientUpdatedAt, op.clientUpdatedAt)) {
    force.add(op.id);
    return true;
  }
  const d = op.data;
  // The source may be gone (deleted) or not yet synced: the link is only informative.
  const source = d.sourceId
    ? await prisma.workout.findFirst({ where: { id: d.sourceId, userId }, select: { id: true } })
    : null;
  const values = {
    name: d.name,
    date: d.date ? new Date(d.date) : null,
    isTemplate: d.isTemplate,
    sortOrder: d.sortOrder,
    sourceId: source?.id ?? null,
    clientUpdatedAt: new Date(op.clientUpdatedAt),
  };
  await prisma.workout.upsert({
    where: { id: op.id },
    create: { ...values, id: op.id, userId, createdAt: new Date(d.createdAt) },
    update: values,
  });
  return true;
}

async function putWorkoutExercise(
  prisma: PrismaClient,
  userId: string,
  op: OpOf<"workoutExercise.put">,
  force: Set<string>,
  buried: Set<string>
) {
  const d = op.data;
  const workout = await prisma.workout.findUnique({ where: { id: d.workoutId }, select: { userId: true } });
  if (!workout) {
    // Workout deleted elsewhere: dropped with it. Not synced yet: retried.
    return buried.has(`workout:${d.workoutId}`);
  }
  if (workout.userId !== userId) return true;
  const stored = await prisma.workoutExercise.findUnique({
    where: { id: op.id },
    select: { userId: true, clientUpdatedAt: true, workout: { select: { userId: true } } },
  });
  if (stored && stored.workout.userId !== userId) return true;
  if (stored && newer(stored.clientUpdatedAt, op.clientUpdatedAt)) {
    force.add(op.id);
    return true;
  }
  // A catalogue exercise or one of the user's own (a deleted custom exercise
  // stays usable in the sessions that hold it).
  const exercise = await prisma.exercise.findFirst({
    where: { id: d.exerciseId, OR: [{ ownerId: null }, { ownerId: userId }] },
    select: { id: true },
  });
  if (!exercise) {
    force.add(op.id);
    return true;
  }
  const values = {
    workoutId: d.workoutId,
    exerciseId: d.exerciseId,
    order: d.order,
    plannedSets: d.plannedSets,
    plannedSetType: d.plannedSetType,
    dropSteps: d.dropSteps,
    dropAmount: d.dropAmount,
    dropUnit: d.dropUnit,
    dropScope: d.dropScope,
    // Only when sent: an older app leaves the duration settings as they are.
    ...(d.trackMode !== undefined && { trackMode: d.trackMode }),
    ...(d.plannedDurationSec !== undefined && { plannedDurationSec: d.plannedDurationSec }),
    ...(d.plannedDistanceKm !== undefined && { plannedDistanceKm: d.plannedDistanceKm }),
    clientUpdatedAt: new Date(op.clientUpdatedAt),
  };
  await prisma.workoutExercise.upsert({
    where: { id: op.id },
    create: { ...values, id: op.id, userId },
    update: values,
  });
  return true;
}

/**
 * A note on an exercise the user can see (the catalogue or their own). An
 * older edit than the stored one is dropped, and the stored note sent back.
 */
async function putExerciseNote(
  prisma: PrismaClient,
  userId: string,
  op: OpOf<"exerciseNote.put">,
  force: Set<string>
) {
  const exercise = await prisma.exercise.findFirst({
    where: { id: op.id, OR: [{ ownerId: null }, { ownerId: userId }] },
    select: { id: true },
  });
  if (!exercise) return; // unknown or another user's: dropped
  const where = { userId_exerciseId: { userId, exerciseId: op.id } };
  const stored = await prisma.exerciseNote.findUnique({ where, select: { clientUpdatedAt: true } });
  if (stored && newer(stored.clientUpdatedAt, op.clientUpdatedAt)) {
    force.add(op.id);
    return;
  }
  const values = { text: op.data.text.trim(), clientUpdatedAt: new Date(op.clientUpdatedAt) };
  await prisma.exerciseNote.upsert({
    where,
    create: { ...values, userId, exerciseId: op.id },
    update: values,
  });
}

type Force = { workout: Set<string>; workoutExercise: Set<string>; setLog: Set<string>; exerciseNote: Set<string> };

/** Rows changed after `since` (everything when null), plus the forced ones. */
async function pull(prisma: PrismaClient, userId: string, since: Date | null, force: Force) {
  const changed = (ids: Set<string>, idField: "id" | "clientId" = "id") =>
    since ? { OR: [{ updatedAt: { gt: since } }, { [idField]: { in: [...ids] } }] } : {};

  const [workouts, workoutExercises, setLogs, notes, tombstones] = await Promise.all([
    prisma.workout.findMany({ where: { userId, ...changed(force.workout) } }),
    prisma.workoutExercise.findMany({ where: { workout: { userId }, ...changed(force.workoutExercise) } }),
    prisma.setLog.findMany({
      where: { workoutExercise: { workout: { userId } }, ...changed(force.setLog, "clientId") },
    }),
    prisma.exerciseNote.findMany({
      // A full pull skips empty notes: the device starts from nothing.
      where: since
        ? { userId, OR: [{ updatedAt: { gt: since } }, { exerciseId: { in: [...force.exerciseNote] } }] }
        : { userId, text: { not: "" } },
      select: { exerciseId: true, text: true },
    }),
    since
      ? prisma.tombstone.findMany({
          where: { userId, deletedAt: { gt: since } },
          select: { entity: true, entityId: true },
        })
      : Promise.resolve([]),
  ]);

  const exerciseRows = await prisma.exercise.findMany({
    where: { id: { in: [...new Set(workoutExercises.map((we) => we.exerciseId))] } },
    select: {
      id: true,
      name: true,
      category: true,
      bodyPart: true,
      equipment: true,
      target: true,
      secondaryMuscles: true,
      image: true,
      gifUrl: true,
    },
  });

  const isoOrNull = (d: Date | null) => (d ? d.toISOString() : null);
  return {
    workouts: workouts.map(
      (w): SyncedWorkout => ({
        id: w.id,
        name: w.name,
        date: isoOrNull(w.date),
        isTemplate: w.isTemplate,
        sortOrder: w.sortOrder,
        sourceId: w.sourceId,
        createdAt: w.createdAt.toISOString(),
        updatedAt: isoOrNull(w.updatedAt),
      })
    ),
    workoutExercises: workoutExercises.map(
      (we): SyncedWorkoutExercise => ({
        id: we.id,
        workoutId: we.workoutId,
        exerciseId: we.exerciseId,
        order: we.order,
        plannedSets: we.plannedSets,
        plannedSetType: parseSetType(we.plannedSetType),
        dropSteps: we.dropSteps,
        dropAmount: we.dropAmount,
        dropUnit: we.dropUnit === "kg" ? "kg" : "percent",
        dropScope: we.dropScope === "all" ? "all" : "last",
        trackMode: parseTrackMode(we.trackMode),
        plannedDurationSec: we.plannedDurationSec,
        plannedDistanceKm: we.plannedDistanceKm,
        updatedAt: isoOrNull(we.updatedAt),
      })
    ),
    setLogs: setLogs.map(
      (s): SyncedSetLog => ({
        clientId: s.clientId,
        workoutExerciseId: s.workoutExerciseId,
        setNumber: s.setNumber,
        setType: parseSetType(s.setType),
        dropIndex: s.dropIndex,
        unilateral: s.unilateral,
        reps: s.reps,
        weight: s.weight,
        repsRight: s.repsRight,
        weightRight: s.weightRight,
        rpe: s.rpe,
        note: s.note,
        durationSec: s.durationSec,
        distanceKm: s.distanceKm,
        createdAt: s.createdAt.toISOString(),
        updatedAt: isoOrNull(s.updatedAt),
      })
    ),
    exercises: exerciseRows.map(
      (e): SyncedExercise => ({
        ...e,
        secondaryMuscles: secondaryMusclesOf(e.secondaryMuscles),
      })
    ),
    exerciseNotes: notes satisfies SyncedExerciseNote[],
    tombstones: tombstones as SyncResponse["tombstones"],
  };
}
