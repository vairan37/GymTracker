import { localDb, getMeta, type LocalExercise, type LocalWorkoutExercise } from "./db";
import { buildStatsDataset, type StatsDataset, type UserSetLogRow } from "@/lib/stats";
import { sessionHistory } from "@/lib/sessionHistory";
import { groupSets, pickSetPlan } from "@/lib/sets";
import { planTemplateReset, type TemplateReset } from "@/lib/sessionReset";
import type { ExerciseSummary } from "@/lib/types";
import type { SyncedPrefs } from "@/lib/sync/protocol";
import type { ActiveSessionData } from "@/components/session/ActiveSession";

/** Reads for the pages, all from IndexedDB (see db.ts). Meant for useLiveQuery. */

export const DEFAULT_PREFS: SyncedPrefs = {
  email: "",
  units: "kg",
  weeklyGoal: 4,
  bodyWeightKg: null,
  weightStepKg: 1.5,
  restSeconds: 90,
};

/** Whether a first sync has filled the device (until then, "not found" may just mean "not loaded"). */
export async function hasSynced() {
  return (await getMeta("lastSyncedAt")) !== undefined;
}

export async function readPrefs(): Promise<SyncedPrefs> {
  return (await getMeta("prefs")) ?? DEFAULT_PREFS;
}

export function exerciseSummary(e: LocalExercise | undefined, id: string): ExerciseSummary {
  return {
    id,
    name: e?.name ?? "Exercice",
    category: e?.category ?? "",
    bodyPart: e?.bodyPart ?? "",
    equipment: e?.equipment ?? "",
    target: e?.target ?? "",
    image: e?.image ?? "",
    secondaryMuscles: e?.secondaryMuscles ?? [],
  };
}

export type ActiveSessionLoad =
  | { status: "loading" }
  | { status: "missing" }
  | { status: "ready"; workout: ActiveSessionData; prefs: SyncedPrefs };

/** The running session with each exercise's history; "missing" once synced and still unknown. */
export async function readActiveSession(workoutId: string): Promise<ActiveSessionLoad> {
  const workout = await localDb.workouts.get(workoutId);
  if (!workout) return { status: (await hasSynced()) ? "missing" : "loading" };

  const [items, prefs] = await Promise.all([
    localDb.workoutExercises.where("workoutId").equals(workoutId).sortBy("order"),
    readPrefs(),
  ]);
  const exerciseIds = [...new Set(items.map((we) => we.exerciseId))];
  const exercises = await localDb.exercises.bulkGet(exerciseIds);
  const byId = new Map(exercises.filter((e) => e !== undefined).map((e) => [e.id, e]));

  // History of these exercises only: their workout exercises, sets and workouts.
  const otherWe = await localDb.workoutExercises.where("exerciseId").anyOf(exerciseIds).toArray();
  const [sets, workouts] = await Promise.all([
    localDb.setLogs.where("workoutExerciseId").anyOf(otherWe.map((we) => we.id)).toArray(),
    localDb.workouts.bulkGet([...new Set(otherWe.map((we) => we.workoutId))]),
  ]);
  const history = sessionHistory(
    {
      workouts: workouts.filter((w) => w !== undefined),
      workoutExercises: otherWe,
      exercises: [...byId.values()],
      sets,
    },
    workoutId,
    exerciseIds,
    prefs.bodyWeightKg
  );

  return {
    status: "ready",
    prefs,
    workout: {
      id: workout.id,
      name: workout.name,
      exercises: items.map((we) => ({
        id: we.id,
        order: we.order,
        ...pickSetPlan(we),
        exercise: exerciseSummary(byId.get(we.exerciseId), we.exerciseId),
        lastTime: history.get(we.exerciseId)?.lastTime ?? [],
        liftHistory: history.get(we.exerciseId)?.liftHistory ?? [],
      })),
    },
  };
}

/** A workout as the lists use it, dates as Date, with its exercises in order. */
export type ListWorkout = {
  id: string;
  name: string;
  date: Date | null;
  createdAt: Date;
  isTemplate: boolean;
  sortOrder: number;
  sourceId: string | null;
  exercises: (LocalWorkoutExercise & { exercise: ExerciseSummary & { secondaryMuscles: string[] } })[];
};

/** Every workout of the device's account, exercises joined. */
export async function readWorkouts(): Promise<ListWorkout[]> {
  const [workouts, wes, exercises] = await Promise.all([
    localDb.workouts.toArray(),
    localDb.workoutExercises.toArray(),
    localDb.exercises.toArray(),
  ]);
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const byWorkout = new Map<string, ListWorkout["exercises"]>();
  for (const we of [...wes].sort((a, b) => a.order - b.order)) {
    const list = byWorkout.get(we.workoutId) ?? [];
    const exercise = exerciseSummary(exById.get(we.exerciseId), we.exerciseId);
    list.push({ ...we, exercise: { ...exercise, secondaryMuscles: exercise.secondaryMuscles ?? [] } });
    byWorkout.set(we.workoutId, list);
  }
  return workouts.map((w) => ({
    id: w.id,
    name: w.name,
    date: w.date ? new Date(w.date) : null,
    createdAt: new Date(w.createdAt),
    isTemplate: w.isTemplate,
    sortOrder: w.sortOrder,
    sourceId: w.sourceId,
    exercises: byWorkout.get(w.id) ?? [],
  }));
}

/** Workouts holding a duration set (cardio, planks): logged sessions the stats rows leave out. */
export async function readTimedWorkoutIds(): Promise<string[]> {
  const ids = new Set<string>();
  await localDb.setLogs.each((s) => {
    if (s.durationSec != null) ids.add(s.workoutId);
  });
  return [...ids];
}

/** Every set of the account as the stats rows (UserSetLogRow), oldest first. */
export async function readUserSetLogs(): Promise<UserSetLogRow[]> {
  const [sets, wes, workouts, exercises] = await Promise.all([
    localDb.setLogs.orderBy("createdAt").toArray(),
    localDb.workoutExercises.toArray(),
    localDb.workouts.toArray(),
    localDb.exercises.toArray(),
  ]);
  const weById = new Map(wes.map((we) => [we.id, we]));
  const wById = new Map(workouts.map((w) => [w.id, w]));
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const rows: UserSetLogRow[] = [];
  for (const s of sets) {
    // Duration sets (cardio, planks) have no reps × weight: left out.
    if (s.durationSec != null) continue;
    const we = weById.get(s.workoutExerciseId);
    const w = we && wById.get(we.workoutId);
    if (!we || !w) continue;
    const ex = exerciseSummary(exById.get(we.exerciseId), we.exerciseId);
    rows.push({
      workoutExerciseId: s.workoutExerciseId,
      setNumber: s.setNumber,
      setType: s.setType,
      dropIndex: s.dropIndex,
      unilateral: s.unilateral,
      repsRight: s.repsRight,
      weightRight: s.weightRight,
      exerciseId: ex.id,
      exerciseName: ex.name,
      target: ex.target,
      equipment: ex.equipment,
      weight: s.weight,
      reps: s.reps,
      createdAt: new Date(s.createdAt),
      workoutId: w.id,
      workoutName: w.name,
      day: new Date(w.date ?? w.createdAt),
    });
  }
  return rows;
}

/** The stats input, built from the synced tables; null before the first sync. */
export async function readStatsDataset(): Promise<StatsDataset | null> {
  const [userId, cursor, prefs] = await Promise.all([getMeta("userId"), getMeta("lastSyncedAt"), readPrefs()]);
  if (!userId || !cursor) return null;
  const [workouts, workoutExercises, exercises, sets] = await Promise.all([
    localDb.workouts.toArray(),
    localDb.workoutExercises.toArray(),
    localDb.exercises.toArray(),
    localDb.setLogs.toArray(),
  ]);
  return buildStatsDataset(
    userId,
    { weeklyGoal: prefs.weeklyGoal, bodyWeightKg: prefs.bodyWeightKg, units: prefs.units },
    { workouts, workoutExercises, exercises, sets },
    cursor
  );
}

/**
 * What « Revenir à la séance type » would do to a running session, and how
 * many done sets it would erase (those of the exercises it removes). Null
 * when the session has no template on the device any more, or is a template.
 */
export async function loadTemplateReset(workoutId: string): Promise<{ reset: TemplateReset; lostSets: number } | null> {
  const workout = await localDb.workouts.get(workoutId);
  if (!workout || workout.isTemplate || !workout.sourceId) return null;
  const template = await localDb.workouts.get(workout.sourceId);
  if (!template) return null;
  const [session, templateRows] = await Promise.all([
    localDb.workoutExercises.where("workoutId").equals(workoutId).toArray(),
    localDb.workoutExercises.where("workoutId").equals(template.id).toArray(),
  ]);
  const reset = planTemplateReset(session, templateRows);
  const lost = reset.remove.length
    ? await localDb.setLogs.where("workoutExerciseId").anyOf(reset.remove).filter((l) => !l.deleted).toArray()
    : [];
  return { reset, lostSets: groupSets(lost).length };
}
