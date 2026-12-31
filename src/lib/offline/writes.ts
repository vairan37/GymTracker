import {
  localDb,
  liveSetLogs,
  getMeta,
  removeWorkoutLocally,
  removeWorkoutExerciseLocally,
  type LocalExercise,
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
import { planTemplateReset } from "@/lib/sessionReset";
import { defaultPlanFor, parseTrackMode } from "@/lib/trackMode";

/**
 * Every local write goes through here: the row changes in its table and the
 * outbox records it in the same transaction, then a sync is requested.
 * Nothing waits for the network.
 */

const tables = () => [
  localDb.workouts,
  localDb.workoutExercises,
  localDb.setLogs,
  localDb.exercises,
  localDb.exerciseNotes,
  localDb.outbox,
  localDb.meta,
];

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
  patch: Partial<
    Pick<LocalSetLog, "reps" | "weight" | "repsRight" | "weightRight" | "rpe" | "note" | "durationSec" | "distanceKm">
  >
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

// ── Exercises of a running session ───────────────────────────────────────

/** A session's workout, refusing a template: a session never edits the template it came from. */
async function sessionOf(workoutId: string): Promise<LocalWorkout> {
  const workout = await localDb.workouts.get(workoutId);
  if (!workout || workout.isTemplate) throw new Error("Pas une séance en cours.");
  return workout;
}

/**
 * Adds an exercise to a running session, right after the one shown, with 3
 * normal sets; the next exercises move down one. Returns the new workout
 * exercise's id. The exercise's row goes on the device too, so the session
 * shows it before any sync.
 */
export function addSessionExercise(workoutId: string, afterWorkoutExerciseId: string, exercise: LocalExercise) {
  return localWrite(async () => {
    await sessionOf(workoutId);
    const items = await localDb.workoutExercises.where("workoutId").equals(workoutId).sortBy("order");
    const after = items.find((we) => we.id === afterWorkoutExerciseId);
    const order = after ? after.order + 1 : items.length;
    const shifted = items.filter((we) => we.order >= order);
    for (const we of shifted) await localDb.workoutExercises.update(we.id, { order: we.order + 1 });
    const added: LocalWorkoutExercise = {
      id: crypto.randomUUID(),
      workoutId,
      exerciseId: exercise.id,
      order,
      plannedSets: 3,
      plannedSetType: "normal",
      dropSteps: 3,
      dropAmount: 20,
      dropUnit: "percent",
      dropScope: "last",
      // A cardio exercise starts as 1 × 20 min (see defaultPlanFor).
      ...defaultPlanFor(exercise),
    };
    await localDb.workoutExercises.put(added);
    await localDb.exercises.put(exercise);
    await enqueue([added, ...shifted].map((we) => ({ kind: "workoutExercise.put" as const, id: we.id })));
    return added.id;
  });
}

/**
 * Changes the exercise of a running session's slot, keeping its set plan.
 * Its sets are deleted (the user confirmed it), their deletion queued.
 */
export function changeSessionExercise(workoutExerciseId: string, exercise: LocalExercise) {
  return localWrite(async () => {
    const we = await localDb.workoutExercises.get(workoutExerciseId);
    if (!we) throw new Error("Exercice introuvable.");
    await sessionOf(we.workoutId);
    const setIds = await localDb.setLogs.where("workoutExerciseId").equals(workoutExerciseId).primaryKeys();
    await localDb.setLogs.bulkDelete(setIds);
    // The set plan stays, unless the new exercise is of the other kind (cardio
    // for a lift, or back): then it starts from its own default.
    const plan = defaultPlanFor(exercise);
    const sameMode = (parseTrackMode(we.trackMode) === "reps") === (plan.trackMode === "reps");
    await localDb.workoutExercises.update(workoutExerciseId, { exerciseId: exercise.id, ...(sameMode ? {} : plan) });
    await localDb.exercises.put(exercise);
    await enqueue([
      ...setIds.map((id) => ({ kind: "setLog.delete" as const, id, workoutExerciseId })),
      { kind: "workoutExercise.put", id: workoutExerciseId },
    ]);
  });
}

/**
 * Logs an exercise of a running session by time or by distance, this once:
 * its template keeps its own setting. The planned time and distance stay as
 * they are, so that switching back finds its goal again.
 */
export function setSessionTrackMode(workoutExerciseId: string, trackMode: "duration" | "distance") {
  return localWrite(async () => {
    const we = await localDb.workoutExercises.get(workoutExerciseId);
    if (!we) throw new Error("Exercice introuvable.");
    await sessionOf(we.workoutId);
    await localDb.workoutExercises.update(workoutExerciseId, { trackMode });
    await enqueue([{ kind: "workoutExercise.put", id: workoutExerciseId }]);
  });
}

/**
 * Removes an exercise from a running session, with its sets (the user
 * confirmed it when there were any); the next exercises move up one. A
 * session keeps at least one exercise: to stop, the user ends it.
 */
export function removeSessionExercise(workoutExerciseId: string) {
  return localWrite(async () => {
    const we = await localDb.workoutExercises.get(workoutExerciseId);
    if (!we) throw new Error("Exercice introuvable.");
    await sessionOf(we.workoutId);
    const items = await localDb.workoutExercises.where("workoutId").equals(we.workoutId).sortBy("order");
    if (items.length <= 1) throw new Error("Une séance garde au moins un exercice.");
    // Its sets and their pending edits go with it: the server deletes them with the exercise.
    await removeWorkoutExerciseLocally(workoutExerciseId);
    const shifted = items.filter((it) => it.order > we.order);
    for (const it of shifted) await localDb.workoutExercises.update(it.id, { order: it.order - 1 });
    await enqueue([
      { kind: "workoutExercise.delete", id: workoutExerciseId },
      ...shifted.map((it) => ({ kind: "workoutExercise.put" as const, id: it.id })),
    ]);
  });
}

/**
 * « Revenir à la séance type »: the session back to its template exactly
 * (see planTemplateReset). The exercises it keeps keep their sets; the ones
 * it removes lose theirs (the user confirmed it when there were any).
 */
export function resetSessionToTemplate(workoutId: string) {
  return localWrite(async () => {
    const workout = await sessionOf(workoutId);
    const template = workout.sourceId ? await localDb.workouts.get(workout.sourceId) : undefined;
    if (!template) throw new Error("La séance type n'existe plus.");
    const [session, templateRows] = await Promise.all([
      localDb.workoutExercises.where("workoutId").equals(workoutId).toArray(),
      localDb.workoutExercises.where("workoutId").equals(template.id).toArray(),
    ]);
    const plan = planTemplateReset(session, templateRows);
    if (!plan.changed) return;
    const ops: Parameters<typeof enqueue>[0] = [];
    for (const id of plan.remove) {
      await removeWorkoutExerciseLocally(id);
      ops.push({ kind: "workoutExercise.delete", id });
    }
    const byId = new Map(session.map((we) => [we.id, we]));
    const templateById = new Map(templateRows.map((we) => [we.id, we]));
    // The template row's set plan, typed as the device stores it.
    const planOf = (templateRowId: string) => {
      const {
        plannedSets,
        plannedSetType,
        dropSteps,
        dropAmount,
        dropUnit,
        dropScope,
        trackMode,
        plannedDurationSec,
        plannedDistanceKm,
      } = templateById.get(templateRowId)!;
      return {
        plannedSets,
        plannedSetType,
        dropSteps,
        dropAmount,
        dropUnit,
        dropScope,
        trackMode: parseTrackMode(trackMode),
        plannedDurationSec: plannedDurationSec ?? null,
        plannedDistanceKm: plannedDistanceKm ?? null,
      };
    };
    for (const k of plan.keep) {
      const we = byId.get(k.id)!;
      const next: LocalWorkoutExercise = { ...we, ...planOf(k.from), order: k.order };
      if (JSON.stringify(next) === JSON.stringify(we)) continue;
      await localDb.workoutExercises.put(next);
      ops.push({ kind: "workoutExercise.put", id: k.id });
    }
    for (const c of plan.create) {
      const id = crypto.randomUUID();
      const row: LocalWorkoutExercise = { id, workoutId, exerciseId: c.exerciseId, order: c.order, ...planOf(c.from) };
      await localDb.workoutExercises.put(row);
      ops.push({ kind: "workoutExercise.put", id });
    }
    await enqueue(ops);
  });
}

/** Deletes a workout with its exercises and sets; their pending edits are dropped with them. */
export function deleteWorkout(workoutId: string) {
  return localWrite(async () => {
    await removeWorkoutLocally(workoutId);
    await enqueue([{ kind: "workout.delete", id: workoutId }]);
  });
}

/** Saves the templates' order (the "Séances" page edit mode, also read by the home page). */
export function setTemplateOrder(ids: readonly string[]) {
  return localWrite(async () => {
    for (const [sortOrder, id] of ids.entries()) {
      if ((await localDb.workouts.update(id, { sortOrder })) > 0) {
        await enqueue([{ kind: "workout.put", id }]);
      }
    }
  });
}

// ── Exercise notes ────────────────────────────────────────────────────────

/** Saves the user's note on an exercise; an empty text clears it. */
export function setExerciseNote(exerciseId: string, text: string) {
  return localWrite(async () => {
    const trimmed = text.trim();
    const stored = await localDb.exerciseNotes.get(exerciseId);
    if ((stored?.text ?? "") === trimmed) return;
    await localDb.exerciseNotes.put({ exerciseId, text: trimmed });
    await enqueue([{ kind: "exerciseNote.put", id: exerciseId }]);
  });
}
