import { localDb, getMeta, type LocalExercise } from "./db";
import { sessionHistory } from "@/lib/sessionHistory";
import { pickSetPlan } from "@/lib/sets";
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
