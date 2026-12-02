import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { parseSetType, pickSetPlan } from "@/lib/sets";
import { getLastSetsByExercise } from "@/lib/server/lastSets";
import { getLiftHistoryByExercise } from "@/lib/server/liftHistory";
import { ActiveSession } from "@/components/session/ActiveSession";

export default async function ActiveSessionPage({
  params,
}: PageProps<"/workouts/[id]/active">) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { bodyWeightKg: true, weightStepKg: true, restSeconds: true },
  });

  const workout = await prisma.workout.findFirst({
    where: { id, userId },
    include: {
      exercises: {
        orderBy: { order: "asc" },
        include: { exercise: true, setLogs: true },
      },
    },
  });

  if (!workout) notFound();

  // How each exercise was done last time (another session): one query for
  // all of them, then kept in memory client-side to prefill the composer.
  const exerciseIds = workout.exercises.map((we) => we.exerciseId);
  const [lastTime, liftHistory] = await Promise.all([
    getLastSetsByExercise(prisma, userId, workout.id, exerciseIds),
    // PR / 1RM / average under the exercise name: earlier sessions only, the
    // running one is added client-side from its live sets.
    getLiftHistoryByExercise(prisma, userId, workout.id, exerciseIds, user?.bodyWeightKg ?? null),
  ]);

  const serverSetLogs = workout.exercises.flatMap((we) =>
    we.setLogs.map((s) => ({
      clientId: s.clientId,
      workoutExerciseId: we.id,
      setNumber: s.setNumber,
      setType: parseSetType(s.setType),
      dropIndex: s.dropIndex,
      unilateral: s.unilateral,
      reps: s.reps,
      weight: s.weight,
      repsRight: s.repsRight,
      weightRight: s.weightRight,
      rpe: s.rpe,
      note: s.note,
      createdAt: s.createdAt.toISOString(),
    }))
  );

  return (
    <ActiveSession
      userBodyWeightKg={user?.bodyWeightKg ?? null}
      userWeightStepKg={user?.weightStepKg ?? 1.5}
      userRestSeconds={user?.restSeconds ?? 90}
      workout={{
        id: workout.id,
        name: workout.name,
        exercises: workout.exercises.map((we) => ({
          id: we.id,
          order: we.order,
          lastTime: lastTime.get(we.exerciseId) ?? [],
          liftHistory: liftHistory.get(we.exerciseId) ?? [],
          ...pickSetPlan(we),
          exercise: {
            id: we.exercise.id,
            name: we.exercise.name,
            category: we.exercise.category,
            bodyPart: we.exercise.bodyPart,
            equipment: we.exercise.equipment,
            target: we.exercise.target,
            image: we.exercise.image,
          },
        })),
      }}
      serverSetLogs={serverSetLogs}
    />
  );
}
