import { prisma } from "@/lib/db";
import { requirePageUserId } from "@/lib/session";
import { CustomExerciseForm } from "@/components/exercises/CustomExerciseForm";

export default async function NewExercisePage() {
  const userId = await requirePageUserId();
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
  return <CustomExerciseForm displayName={user?.displayName ?? null} />;
}
