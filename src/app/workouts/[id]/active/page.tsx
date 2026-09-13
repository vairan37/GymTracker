import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { ActiveSession } from "@/components/session/ActiveSession";

export default async function ActiveSessionPage({
  params,
}: PageProps<"/workouts/[id]/active">) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) redirect("/login");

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

  const serverSetLogs = workout.exercises.flatMap((we) =>
    we.setLogs.map((s) => ({
      clientId: s.clientId,
      workoutExerciseId: we.id,
      setNumber: s.setNumber,
      reps: s.reps,
      weight: s.weight,
      rpe: s.rpe,
      note: s.note,
      createdAt: s.createdAt.toISOString(),
    }))
  );

  return (
    <ActiveSession
      workout={{
        id: workout.id,
        name: workout.name,
        exercises: workout.exercises.map((we) => ({
          id: we.id,
          order: we.order,
          plannedSets: we.plannedSets,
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
