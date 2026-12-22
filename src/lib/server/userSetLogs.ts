import { prisma } from "@/lib/db";
import type { UserSetLogRow } from "@/lib/stats";

export async function getUserSetLogs(userId: string): Promise<UserSetLogRow[]> {
  const logs = await prisma.setLog.findMany({
    // Duration sets (cardio, planks) have no reps × weight: left out.
    where: { workoutExercise: { workout: { userId } }, durationSec: null },
    include: {
      workoutExercise: {
        include: {
          exercise: { select: { id: true, name: true, target: true, equipment: true } },
          workout: { select: { id: true, name: true, date: true, createdAt: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return logs.map((l) => ({
    workoutExerciseId: l.workoutExerciseId,
    setNumber: l.setNumber,
    setType: l.setType,
    dropIndex: l.dropIndex,
    unilateral: l.unilateral,
    repsRight: l.repsRight,
    weightRight: l.weightRight,
    exerciseId: l.workoutExercise.exercise.id,
    exerciseName: l.workoutExercise.exercise.name,
    target: l.workoutExercise.exercise.target,
    equipment: l.workoutExercise.exercise.equipment,
    weight: l.weight,
    reps: l.reps,
    createdAt: l.createdAt,
    workoutId: l.workoutExercise.workout.id,
    workoutName: l.workoutExercise.workout.name,
    day: l.workoutExercise.workout.date ?? l.workoutExercise.workout.createdAt,
  }));
}
