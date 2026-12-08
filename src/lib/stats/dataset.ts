import type { UserSetLogRow } from "./core";
import { muscleGroupOf, type MuscleSlug } from "./muscles";

export const STATS_DATASET_VERSION = 1;

/**
 * Everything the stats need about one user, as plain JSON, built on the
 * device from the synced tables (buildStatsDataset) so the stats are
 * computed on the client — offline included. Dates are ISO strings.
 * Templates are left out: only real sessions count.
 */
export type StatsDataset = {
  version: typeof STATS_DATASET_VERSION;
  userId: string;
  /** ISO time of the last sync the data comes from. */
  generatedAt: string;
  user: { weeklyGoal: number; bodyWeightKg: number | null; units: string };
  exercises: Record<string, StatsExercise>;
  sessions: Record<string, StatsSession>;
  /** Every workout exercise of a session, so a set logged offline can be joined. */
  workoutExercises: Record<string, { workoutId: string; exerciseId: string }>;
  sets: StatsSet[];
};

export type StatsExercise = { id: string; name: string; target: string; bodyPart: string; equipment: string; image: string };

export type StatsSession = { name: string; /** The workout's date, or its createdAt if undated. */ day: string };

export type StatsSet = {
  clientId: string;
  workoutExerciseId: string;
  setNumber: number;
  setType: string;
  dropIndex: number;
  unilateral: boolean;
  reps: number | null;
  weight: number | null;
  repsRight: number | null;
  weightRight: number | null;
  createdAt: string;
};

/** One set row joined with its exercise and session — the input of every aggregation. */
export type StatRow = UserSetLogRow & {
  clientId: string;
  bodyPart: string;
  muscle: MuscleSlug;
};

/** Joins the dataset into rows, oldest first. Rows whose workout exercise is unknown are dropped. */
export function toStatRows(dataset: StatsDataset): StatRow[] {
  const rows: StatRow[] = [];
  for (const set of dataset.sets) {
    const we = dataset.workoutExercises[set.workoutExerciseId];
    const exercise = we && dataset.exercises[we.exerciseId];
    const session = we && dataset.sessions[we.workoutId];
    if (!exercise || !session) continue;
    rows.push({
      ...set,
      createdAt: new Date(set.createdAt),
      exerciseId: exercise.id,
      exerciseName: exercise.name,
      target: exercise.target,
      bodyPart: exercise.bodyPart,
      equipment: exercise.equipment,
      muscle: muscleGroupOf(exercise),
      workoutId: we.workoutId,
      workoutName: session.name,
      day: new Date(session.day),
    });
  }
  return rows.sort((a, b) => a.day.getTime() - b.day.getTime() || a.createdAt.getTime() - b.createdAt.getTime());
}


type DatasetSource = {
  workouts: readonly { id: string; name: string; date: string | null; createdAt: string; isTemplate: boolean }[];
  workoutExercises: readonly { id: string; workoutId: string; exerciseId: string }[];
  exercises: readonly StatsExercise[];
  sets: readonly (StatsSet & { rpe?: unknown })[];
};

/** Shapes the device's synced tables into a StatsDataset (sessions only, no templates). */
export function buildStatsDataset(
  userId: string,
  user: StatsDataset["user"],
  src: DatasetSource,
  generatedAt: string
): StatsDataset {
  const dataset: StatsDataset = {
    version: STATS_DATASET_VERSION,
    userId,
    generatedAt,
    user,
    exercises: {},
    sessions: {},
    workoutExercises: {},
    sets: [],
  };
  const exercises = new Map(src.exercises.map((e) => [e.id, e]));
  for (const w of src.workouts) {
    if (!w.isTemplate) dataset.sessions[w.id] = { name: w.name, day: w.date ?? w.createdAt };
  }
  for (const we of src.workoutExercises) {
    const exercise = exercises.get(we.exerciseId);
    if (!dataset.sessions[we.workoutId] || !exercise) continue;
    dataset.workoutExercises[we.id] = { workoutId: we.workoutId, exerciseId: we.exerciseId };
    dataset.exercises[exercise.id] = {
      id: exercise.id,
      name: exercise.name,
      target: exercise.target,
      bodyPart: exercise.bodyPart,
      equipment: exercise.equipment,
      image: exercise.image,
    };
  }
  for (const s of src.sets) {
    if (!dataset.workoutExercises[s.workoutExerciseId]) continue;
    dataset.sets.push({
      clientId: s.clientId,
      workoutExerciseId: s.workoutExerciseId,
      setNumber: s.setNumber,
      setType: s.setType,
      dropIndex: s.dropIndex,
      unilateral: s.unilateral,
      reps: s.reps,
      weight: s.weight,
      repsRight: s.repsRight,
      weightRight: s.weightRight,
      createdAt: s.createdAt,
    });
  }
  dataset.sets.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return dataset;
}
