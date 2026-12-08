import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { findOwnCustomExercise } from "@/lib/server/customExercises";
import { CustomExerciseForm } from "@/components/exercises/CustomExerciseForm";

export default async function EditExercisePage({
  params,
}: PageProps<"/exercises/[id]/edit">) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  // Only the owner's own custom exercises can be edited; catalogue ones 404.
  const custom = await findOwnCustomExercise(prisma, userId, id);
  if (!custom) notFound();

  return (
    <CustomExerciseForm
      initial={{
        exerciseId: custom.exerciseId,
        name: custom.name,
        muscleGroup: custom.muscleGroup,
        equipment: custom.equipment,
        instructions: custom.instructions,
        imageUrl: custom.imageUrl,
        imageKind: custom.imageKind,
      }}
    />
  );
}
