import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { MuscleSuggestForm } from "@/components/workouts/MuscleSuggestForm";

export default async function SuggestExercisesPage({
  params,
}: PageProps<"/workouts/[id]/suggest">) {
  const { id } = await params;

  const workout = await prisma.workout.findUnique({
    where: { id },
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
