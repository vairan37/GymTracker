import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { parseSetType, pickSetPlan } from "@/lib/sets";
import { ActiveSession } from "@/components/session/ActiveSession";

export default async function ActiveSessionPage({
  params,
}: PageProps<"/workouts/[id]/active">) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { bodyWeightKg: true, weightStepKg: true },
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

  // Unilateral is remembered per exercise without storing a preference: the
  // composer starts the way this exercise was last done in another session.
  const lastModes = await Promise.all(
    workout.exercises.map((we) =>
      prisma.setLog.findFirst({
        where: {
          dropIndex: 0,
          workoutExercise: { exerciseId: we.exerciseId, workoutId: { not: workout.id }, workout: { userId } },
        },
        orderBy: { createdAt: "desc" },
        select: { unilateral: true },
      })
    )
  );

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
      workout={{
        id: workout.id,
        name: workout.name,
        exercises: workout.exercises.map((we, i) => ({
          id: we.id,
          order: we.order,
          lastUnilateral: lastModes[i]?.unilateral ?? false,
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
