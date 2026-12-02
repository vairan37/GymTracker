import type { PrismaClient } from "@/generated/prisma";
import { exerciseSessions, type LiftPoint, type UserSetLogRow } from "@/lib/stats";

/**
 * For each requested exercise, one point per earlier session (oldest first,
 * `excludeWorkoutId` left out: the running session is added client-side from
 * its live sets). Sessions are summarized here so the page only ships a few
 * numbers per session, not every set of the history.
 */
export async function getLiftHistoryByExercise(
  prisma: Pick<PrismaClient, "setLog">,
  userId: string,
  excludeWorkoutId: string,
  exerciseIds: readonly string[],
  bodyWeightKg: number | null
): Promise<Map<string, LiftPoint[]>> {
  const result = new Map<string, LiftPoint[]>();
  if (exerciseIds.length === 0) return result;

  const logs = await prisma.setLog.findMany({
    where: {
      workoutExercise: {
        userId,
        exerciseId: { in: [...new Set(exerciseIds)] },
        workoutId: { not: excludeWorkoutId },
      },
    },
    include: {
      workoutExercise: {
        include: {
          exercise: { select: { id: true, name: true, target: true, equipment: true } },
          workout: { select: { id: true, name: true, date: true, createdAt: true } },
        },
      },
    },
  });

  const byExercise = new Map<string, UserSetLogRow[]>();
  for (const l of logs) {
    const we = l.workoutExercise;
    const row: UserSetLogRow = {
      workoutExerciseId: l.workoutExerciseId,
      setNumber: l.setNumber,
      setType: l.setType,
      dropIndex: l.dropIndex,
      unilateral: l.unilateral,
      repsRight: l.repsRight,
      weightRight: l.weightRight,
      exerciseId: we.exercise.id,
      exerciseName: we.exercise.name,
      target: we.exercise.target,
      equipment: we.exercise.equipment,
      weight: l.weight,
      reps: l.reps,
      createdAt: l.createdAt,
      workoutId: we.workout.id,
      workoutName: we.workout.name,
      day: we.workout.date ?? we.workout.createdAt,
    };
    const list = byExercise.get(row.exerciseId);
    if (list) list.push(row);
    else byExercise.set(row.exerciseId, [row]);
  }
  for (const [exerciseId, rows] of byExercise) {
    result.set(
      exerciseId,
      exerciseSessions(rows, bodyWeightKg).map((s) => ({ load: s.load, oneRepMax: s.oneRepMax }))
    );
  }
  return result;
}
