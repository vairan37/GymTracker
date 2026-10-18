import type { UserSetLogRow } from "./core";
import { muscleGroupOf, type MuscleSlug } from "./muscles";

/**
 * Bump whenever StatsDataset changes shape: a device holding a snapshot of
 * another version drops it and downloads a fresh one.
 */
export const STATS_DATASET_VERSION = 1;

/**
 * Everything the stats need about one user, as plain JSON: what
 * /api/stats/dataset returns and what the device keeps in IndexedDB, so the
 * stats are computed on the client — offline included. Dates are ISO
 * strings. Templates are left out: only real sessions count.
 */
export type StatsDataset = {
  version: typeof STATS_DATASET_VERSION;
  userId: string;
  /** ISO time the server built this snapshot. */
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

/** A device-side row (see LocalSetLog): only the fields the merge reads. */
export type LocalStatsSet = StatsSet & { syncedAt: string | null; deleted?: boolean };

/**
 * Whether the device's copy of a set is newer than the snapshot's: still
 * pending, deleted here, or synced after the snapshot was built (so the
 * snapshot can't hold it yet).
 */
export function isNewerThanSnapshot(local: LocalStatsSet, generatedAt: string): boolean {
  return local.deleted === true || local.syncedAt === null || local.syncedAt > generatedAt;
}

/**
 * Lays the device's recent edits over the server snapshot, so a set logged
 * offline shows up in the stats right away and stays there once synced,
 * until the next snapshot includes it: newer rows replace or add to the
 * snapshot, tombstones remove.
 */
export function mergeLocalSets(dataset: StatsDataset, local: readonly LocalStatsSet[]): StatsDataset {
  const pending = local.filter((l) => isNewerThanSnapshot(l, dataset.generatedAt));
  if (pending.length === 0) return dataset;
  const byClientId = new Map(dataset.sets.map((s) => [s.clientId, s]));
  for (const l of pending) {
    if (l.deleted) {
      byClientId.delete(l.clientId);
      continue;
    }
    if (!dataset.workoutExercises[l.workoutExerciseId]) continue;
    byClientId.set(l.clientId, {
      clientId: l.clientId,
      workoutExerciseId: l.workoutExerciseId,
      setNumber: l.setNumber,
      setType: l.setType,
      dropIndex: l.dropIndex,
      unilateral: l.unilateral,
      reps: l.reps,
      weight: l.weight,
      repsRight: l.repsRight,
      weightRight: l.weightRight,
      createdAt: l.createdAt,
    });
  }
  return { ...dataset, sets: Array.from(byClientId.values()) };
}
