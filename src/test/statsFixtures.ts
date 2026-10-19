import type { StatsDataset, StatsExercise, StatsSet } from "@/lib/stats/dataset";

/** Test-only builders for a small dataset. */

export const EXERCISES: Record<string, StatsExercise> = {
  bench: { id: "bench", name: "Développé couché", target: "pectorals", bodyPart: "chest", equipment: "barbell", image: "" },
  curl: { id: "curl", name: "Curl haltère", target: "biceps", bodyPart: "upper arms", equipment: "dumbbell", image: "" },
  pullup: { id: "pullup", name: "Traction", target: "lats", bodyPart: "back", equipment: "body weight", image: "" },
  row: { id: "row", name: "Rowing barre", target: "upper back", bodyPart: "back", equipment: "barbell", image: "" },
};

type SetSpec = {
  we: string;
  n: number;
  w: number | null;
  r: number | null;
  drop?: number;
  type?: string;
  /** Right side, making the set unilateral. */
  right?: [number | null, number | null];
};

export function set({ we, n, w, r, drop = 0, type, right }: SetSpec, createdAt = "2026-10-01T10:00:00.000Z"): StatsSet {
  return {
    clientId: `${we}-${n}-${drop}`,
    workoutExerciseId: we,
    setNumber: n,
    setType: type ?? (drop > 0 ? "drop" : "normal"),
    dropIndex: drop,
    unilateral: right != null,
    weight: w,
    reps: r,
    weightRight: right?.[0] ?? null,
    repsRight: right?.[1] ?? null,
    createdAt,
  };
}

/**
 * `sessions` maps a workout id to its day and its exercises; each exercise
 * gets the workout exercise id `${workoutId}:${exerciseId}`.
 */
export function dataset(
  sessions: Record<string, { day: string; exercises: string[] }>,
  sets: StatsSet[],
  user: Partial<StatsDataset["user"]> = {}
): StatsDataset {
  const workoutExercises: StatsDataset["workoutExercises"] = {};
  for (const [workoutId, s] of Object.entries(sessions)) {
    for (const exerciseId of s.exercises) workoutExercises[`${workoutId}:${exerciseId}`] = { workoutId, exerciseId };
  }
  return {
    version: 1,
    userId: "u1",
    generatedAt: "2026-10-19T00:00:00.000Z",
    user: { weeklyGoal: 3, bodyWeightKg: null, units: "kg", ...user },
    exercises: EXERCISES,
    sessions: Object.fromEntries(Object.entries(sessions).map(([id, s]) => [id, { name: `Séance ${id}`, day: s.day }])),
    workoutExercises,
    sets,
  };
}
