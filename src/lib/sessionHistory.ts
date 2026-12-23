import { groupSets, parseSetType, type SetType } from "@/lib/sets";
import { exerciseSessions, type LiftPoint, type UserSetLogRow } from "@/lib/stats";

/**
 * What the running session shows about each exercise's past, computed on
 * the device from the synced tables (offline included).
 */

/** One set as it was logged the last time an exercise was done. */
export type HistorySet = {
  setNumber: number;
  setType: SetType;
  unilateral: boolean;
  /** Main step first, then the drop steps. */
  steps: Array<{ reps: number | null; weight: number | null; repsRight: number | null; weightRight: number | null }>;
  /** A duration set (cardio, planks): its time and optional distance. */
  durationSec?: number | null;
  distanceKm?: number | null;
};

type Workout = { id: string; name: string; date: string | null; createdAt: string };
type WorkoutExercise = { id: string; workoutId: string; exerciseId: string };
type Exercise = { id: string; name: string; target: string; equipment: string };
type SetRow = {
  workoutExerciseId: string;
  setNumber: number;
  setType: string;
  dropIndex: number;
  unilateral: boolean;
  reps: number | null;
  weight: number | null;
  repsRight: number | null;
  weightRight: number | null;
  durationSec?: number | null;
  distanceKm?: number | null;
  createdAt: string;
};

export type HistorySource = {
  workouts: readonly Workout[];
  workoutExercises: readonly WorkoutExercise[];
  exercises: readonly Exercise[];
  sets: readonly SetRow[];
};

/**
 * For each exercise of the session: its sets the last time it was done in
 * another workout (the one whose newest set is the most recent), and one
 * PR / 1RM point per earlier session, oldest first.
 */
export function sessionHistory(
  src: HistorySource,
  workoutId: string,
  exerciseIds: readonly string[],
  bodyWeightKg: number | null
): Map<string, { lastTime: HistorySet[]; liftHistory: LiftPoint[] }> {
  const wanted = new Set(exerciseIds);
  const workouts = new Map(src.workouts.map((w) => [w.id, w]));
  const exercises = new Map(src.exercises.map((e) => [e.id, e]));
  const earlierWe = new Map(
    src.workoutExercises.filter((we) => we.workoutId !== workoutId && wanted.has(we.exerciseId)).map((we) => [we.id, we])
  );

  const setsByWe = new Map<string, SetRow[]>();
  for (const s of src.sets) {
    if (!earlierWe.has(s.workoutExerciseId)) continue;
    const list = setsByWe.get(s.workoutExerciseId);
    if (list) list.push(s);
    else setsByWe.set(s.workoutExerciseId, [s]);
  }

  const result = new Map<string, { lastTime: HistorySet[]; liftHistory: LiftPoint[] }>();
  for (const exerciseId of wanted) result.set(exerciseId, { lastTime: [], liftHistory: [] });

  // Last time: the workout exercise with the newest set.
  const latest = new Map<string, { at: string; weId: string }>();
  for (const [weId, sets] of setsByWe) {
    const we = earlierWe.get(weId)!;
    const at = sets.reduce((max, s) => (s.createdAt > max ? s.createdAt : max), "");
    const best = latest.get(we.exerciseId);
    if (!best || at > best.at) latest.set(we.exerciseId, { at, weId });
  }
  for (const [exerciseId, { weId }] of latest) {
    const sorted = [...setsByWe.get(weId)!].sort((a, b) => a.setNumber - b.setNumber || a.dropIndex - b.dropIndex);
    result.get(exerciseId)!.lastTime = groupSets(sorted).map((g) => ({
      setNumber: g.setNumber,
      setType: parseSetType(g.setType),
      unilateral: g.main.unilateral,
      steps: g.steps.map((s) => ({ reps: s.reps, weight: s.weight, repsRight: s.repsRight, weightRight: s.weightRight })),
      ...(g.main.durationSec != null && { durationSec: g.main.durationSec, distanceKm: g.main.distanceKm ?? null }),
    }));
  }

  // Lift history: every earlier session of the exercise.
  const rowsByExercise = new Map<string, UserSetLogRow[]>();
  for (const [weId, sets] of setsByWe) {
    const we = earlierWe.get(weId)!;
    const workout = workouts.get(we.workoutId);
    const exercise = exercises.get(we.exerciseId);
    if (!workout || !exercise) continue;
    const rows = rowsByExercise.get(we.exerciseId) ?? [];
    for (const s of sets) {
      // Duration sets have no load: kept out of the PR / 1RM history.
      if (s.durationSec != null) continue;
      rows.push({
        workoutExerciseId: weId,
        setNumber: s.setNumber,
        setType: s.setType,
        dropIndex: s.dropIndex,
        unilateral: s.unilateral,
        repsRight: s.repsRight,
        weightRight: s.weightRight,
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        target: exercise.target,
        equipment: exercise.equipment,
        weight: s.weight,
        reps: s.reps,
        createdAt: new Date(s.createdAt),
        workoutId: workout.id,
        workoutName: workout.name,
        day: new Date(workout.date ?? workout.createdAt),
      });
    }
    rowsByExercise.set(we.exerciseId, rows);
  }
  for (const [exerciseId, rows] of rowsByExercise) {
    result.get(exerciseId)!.liftHistory = exerciseSessions(rows, bodyWeightKg).map((s) => ({
      load: s.load,
      oneRepMax: s.oneRepMax,
    }));
  }
  return result;
}
