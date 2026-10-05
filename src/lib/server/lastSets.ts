import type { PrismaClient } from "@/generated/prisma";
import { groupSets, parseSetType, type SetType } from "@/lib/sets";

/** One set as it was logged the last time an exercise was done. */
export type HistorySet = {
  setNumber: number;
  setType: SetType;
  unilateral: boolean;
  /** Main step first, then the drop steps. */
  steps: Array<{ reps: number | null; weight: number | null; repsRight: number | null; weightRight: number | null }>;
};

/**
 * For each requested exercise, the sets of the user's latest session of it
 * (excluding `excludeWorkoutId`), in one statement:
 * - json_each turns the exercise ids into rows;
 * - for each one, the correlated subquery seeks the
 *   (userId, exerciseId, lastSetAt) index backwards and stops at the first
 *   match — about one index entry read per exercise, whatever the history;
 * - the sets of that one WorkoutExercise come through SetLog's
 *   workoutExerciseId index.
 * Exported for the query-plan test.
 */
export const LAST_SETS_SQL = `
SELECT we."exerciseId", s."workoutExerciseId", s."setNumber", s."dropIndex", s."setType", s."unilateral",
       s."reps", s."weight", s."repsRight", s."weightRight"
FROM json_each(?) AS e
JOIN "WorkoutExercise" AS we ON we."id" = (
  SELECT last."id" FROM "WorkoutExercise" AS last
  WHERE last."userId" = ? AND last."exerciseId" = e."value"
    AND last."lastSetAt" IS NOT NULL AND last."workoutId" <> ?
  ORDER BY last."lastSetAt" DESC
  LIMIT 1
)
JOIN "SetLog" AS s ON s."workoutExerciseId" = we."id"
ORDER BY s."setNumber", s."dropIndex"`;

type Row = {
  exerciseId: string;
  workoutExerciseId: string;
  setNumber: number | bigint;
  dropIndex: number | bigint;
  setType: string;
  unilateral: number | bigint | boolean;
  reps: number | bigint | null;
  weight: number | null;
  repsRight: number | bigint | null;
  weightRight: number | null;
};

const num = (v: number | bigint | null) => (v == null ? null : Number(v));

export function lastSetsArgs(userId: string, excludeWorkoutId: string, exerciseIds: readonly string[]) {
  return [JSON.stringify([...new Set(exerciseIds)]), userId, excludeWorkoutId] as const;
}

/** exerciseId → its sets last time, in set order. Exercises never done are absent. */
export async function getLastSetsByExercise(
  prisma: Pick<PrismaClient, "$queryRawUnsafe">,
  userId: string,
  excludeWorkoutId: string,
  exerciseIds: readonly string[]
): Promise<Map<string, HistorySet[]>> {
  const result = new Map<string, HistorySet[]>();
  if (exerciseIds.length === 0) return result;

  const rows = await prisma.$queryRawUnsafe<Row[]>(LAST_SETS_SQL, ...lastSetsArgs(userId, excludeWorkoutId, exerciseIds));
  const byExercise = new Map<string, Row[]>();
  for (const row of rows) {
    const list = byExercise.get(row.exerciseId);
    if (list) list.push(row);
    else byExercise.set(row.exerciseId, [row]);
  }
  for (const [exerciseId, exerciseRows] of byExercise) {
    const normalized = exerciseRows.map((r) => ({
      workoutExerciseId: r.workoutExerciseId,
      setNumber: Number(r.setNumber),
      dropIndex: Number(r.dropIndex),
      setType: r.setType,
      unilateral: Boolean(Number(r.unilateral)),
      reps: num(r.reps),
      weight: r.weight,
      repsRight: num(r.repsRight),
      weightRight: r.weightRight,
    }));
    result.set(
      exerciseId,
      groupSets(normalized).map((g) => ({
        setNumber: g.setNumber,
        setType: parseSetType(g.setType),
        unilateral: g.main.unilateral,
        steps: g.steps.map((s) => ({ reps: s.reps, weight: s.weight, repsRight: s.repsRight, weightRight: s.weightRight })),
      }))
    );
  }
  return result;
}
