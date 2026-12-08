import {
  localDb,
  liveSetLogs,
  getMeta,
  removeWorkoutLocally,
  type LocalSetLog,
  type LocalWorkout,
  type LocalWorkoutExercise,
  type OutboxEntry,
} from "./db";
import { requestSync } from "./sync";
import {
  planAddStep,
  planNewSet,
  planRemoveSet,
  planRemoveStep,
  type EditPlan,
  type SetType,
  type StepValues,
} from "@/lib/sets";
import { opKey, type SyncOpKind } from "@/lib/sync/protocol";

/**
 * Every local write goes through here: the row changes in its table and the
 * outbox records it in the same transaction, then a sync is requested.
 * Nothing waits for the network.
 */

const tables = () => [localDb.workouts, localDb.workoutExercises, localDb.setLogs, localDb.outbox, localDb.meta];

async function enqueue(ops: { kind: SyncOpKind; id: string; workoutExerciseId?: string }[]) {
  const userId = (await getMeta("userId")) ?? null;
  const clientUpdatedAt = new Date().toISOString();
  await localDb.outbox.bulkPut(
    ops.map((op): OutboxEntry => ({ key: opKey(op), ...op, clientUpdatedAt, userId }))
  );
}

/** Runs `write` in one transaction over the synced tables and the outbox, then asks for a sync. */
async function localWrite<T>(write: () => Promise<T>): Promise<T> {
  const result = await localDb.transaction("rw", tables(), write);
  requestSync();
  return result;
}

// ── Sets ──────────────────────────────────────────────────────────────────

/**
 * Applies an edit plan to one workout exercise in a single local
 * transaction. Deleted sets leave the table at once; their deletions travel
 * in the same request as the renumbering they cause.
 */
function applyPlan(workoutId: string, workoutExerciseId: string, buildPlan: (rows: LocalSetLog[]) => EditPlan) {
  return localWrite(async () => {
    const plan = buildPlan(await liveSetLogs(workoutExerciseId));
    const ops: Parameters<typeof enqueue>[0] = [];
    for (const clientId of plan.remove) {
      await localDb.setLogs.delete(clientId);
      ops.push({ kind: "setLog.delete", id: clientId, workoutExerciseId });
    }
    for (const { clientId, patch } of plan.update) {
      await localDb.setLogs.update(clientId, { ...patch, syncedAt: null });
      ops.push({ kind: "setLog.put", id: clientId, workoutExerciseId });
    }
    const createdAt = new Date().toISOString();
    for (const row of plan.create) {
      const clientId = crypto.randomUUID();
      await localDb.setLogs.put({
        ...row,
        clientId,
        workoutId,
        workoutExerciseId,
        note: null,
        createdAt,
        syncedAt: null,
      });
      ops.push({ kind: "setLog.put", id: clientId, workoutExerciseId });
    }
    await enqueue(ops);
  });
}

/** Logs a whole set — every step of a drop set, on both sides if unilateral, at once. */
export function logSetGroup(entry: {
  workoutId: string;
  workoutExerciseId: string;
  setType: SetType;
  unilateral: boolean;
  steps: StepValues[];
}) {
  return applyPlan(entry.workoutId, entry.workoutExerciseId, (rows) =>
    planNewSet(rows, entry.setType, entry.steps, entry.unilateral)
  );
}

export function addStep(workoutId: string, workoutExerciseId: string, setNumber: number, values: StepValues) {
  return applyPlan(workoutId, workoutExerciseId, (rows) => planAddStep(rows, setNumber, values));
}

export function removeStep(workoutId: string, workoutExerciseId: string, clientId: string) {
  return applyPlan(workoutId, workoutExerciseId, (rows) => planRemoveStep(rows, clientId));
}

export function removeSet(workoutId: string, workoutExerciseId: string, setNumber: number) {
  return applyPlan(workoutId, workoutExerciseId, (rows) => planRemoveSet(rows, setNumber));
}

export function updateSet(
  clientId: string,
  patch: Partial<Pick<LocalSetLog, "reps" | "weight" | "repsRight" | "weightRight" | "rpe" | "note">>
) {
  return localWrite(async () => {
    const row = await localDb.setLogs.get(clientId);
    if (!row) return;
    await localDb.setLogs.update(clientId, { ...patch, syncedAt: null });
    await enqueue([{ kind: "setLog.put", id: clientId, workoutExerciseId: row.workoutExerciseId }]);
  });
}

// ── Workouts ──────────────────────────────────────────────────────────────

/**
 * Starts a session from a template: a fresh, unlogged copy dated now (set
 * logs never carry over), made on the device. Returns the new workout's id.
 */
export function startSessionFrom(templateId: string): Promise<string | null> {
  return localWrite(async () => {
    const template = await localDb.workouts.get(templateId);
    if (!template) return null;
    const exercises = await localDb.workoutExercises.where("workoutId").equals(templateId).sortBy("order");
    const now = new Date().toISOString();
    const workout: LocalWorkout = {
      id: crypto.randomUUID(),
      name: template.name,
      date: now,
      isTemplate: false,
      sortOrder: 0,
      sourceId: template.id,
      createdAt: now,
    };
    const copies = exercises.map((we): LocalWorkoutExercise => ({ ...we, id: crypto.randomUUID(), workoutId: workout.id }));
    await localDb.workouts.put(workout);
    await localDb.workoutExercises.bulkPut(copies);
    await enqueue([
      { kind: "workout.put", id: workout.id },
      ...copies.map((we) => ({ kind: "workoutExercise.put" as const, id: we.id })),
    ]);
    return workout.id;
  });
}

/** Deletes a workout with its exercises and sets; their pending edits are dropped with them. */
export function deleteWorkout(workoutId: string) {
  return localWrite(async () => {
    await removeWorkoutLocally(workoutId);
    await enqueue([{ kind: "workout.delete", id: workoutId }]);
  });
}

/**
 * Seeds a workout's sets from the snapshot the page was rendered with. Rows
 * with a queued edit keep their local values; synced rows the server no
 * longer has are dropped. (Until the session page reads IndexedDB only.)
 */
export async function seedFromServer(
  workoutId: string,
  serverLogs: Omit<LocalSetLog, "workoutId" | "syncedAt" | "deleted">[]
) {
  await localDb.transaction("rw", localDb.setLogs, localDb.outbox, async () => {
    const pending = new Set(await localDb.outbox.toCollection().primaryKeys());
    const serverIds = new Set(serverLogs.map((l) => l.clientId));
    await localDb.setLogs.bulkPut(
      serverLogs
        .filter((l) => !pending.has(`setLog:${l.clientId}`))
        .map((l) => ({ ...l, workoutId, syncedAt: l.createdAt }))
    );
    await localDb.setLogs
      .where("workoutId")
      .equals(workoutId)
      .filter((l) => !serverIds.has(l.clientId) && !pending.has(`setLog:${l.clientId}`))
      .delete();
  });
}
