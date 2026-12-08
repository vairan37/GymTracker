import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { CustomExerciseForm } from "@/components/exercises/CustomExerciseForm";

export default async function NewExercisePage() {
  const userId = await requireUserId();
  if (!userId) redirect("/login");
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
  return <CustomExerciseForm displayName={user?.displayName ?? null} />;
}
