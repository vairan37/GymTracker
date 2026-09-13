import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { MuscleSuggestForm } from "@/components/workouts/MuscleSuggestForm";

export default async function SuggestExercisesPage({
  params,
}: PageProps<"/workouts/[id]/suggest">) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const workout = await prisma.workout.findFirst({
    where: { id, userId },
    select: { id: true, name: true },
  });
  if (!workout) notFound();

  const bodyParts = await prisma.exercise.findMany({
    distinct: ["bodyPart"],
    select: { bodyPart: true },
    orderBy: { bodyPart: "asc" },
  });

  return (
    <MuscleSuggestForm
      workoutId={workout.id}
      workoutName={workout.name}
      bodyParts={bodyParts.map((b) => b.bodyPart)}
    />
  );
}
