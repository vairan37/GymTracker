import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { pickSetPlan } from "@/lib/sets";
import { WorkoutEditor } from "@/components/workouts/WorkoutEditor";

export default async function WorkoutDetailPage({
  params,
}: PageProps<"/workouts/[id]">) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const workout = await prisma.workout.findFirst({
    where: { id, userId },
    include: {
      exercises: {
        orderBy: { order: "asc" },
        include: { exercise: true },
      },
    },
  });

  if (!workout) notFound();

  return (
    <WorkoutEditor
      workout={{
        id: workout.id,
        name: workout.name,
        date: workout.date ? workout.date.toISOString() : null,
        isTemplate: workout.isTemplate,
        exercises: workout.exercises.map((we) => ({
          id: we.id,
          order: we.order,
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
    />
  );
}
