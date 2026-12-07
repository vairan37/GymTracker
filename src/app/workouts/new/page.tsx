import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { NewWorkoutForm } from "@/components/workouts/NewWorkoutForm";
import { NewWorkoutDesk } from "@/components/workouts/desktop/NewWorkoutDesk";

export default async function NewWorkoutPage() {
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const [templates, bodyParts] = await Promise.all([
    prisma.workout.findMany({
      where: { userId, isTemplate: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      select: { id: true, name: true, _count: { select: { exercises: true } } },
    }),
    prisma.exercise.findMany({
      distinct: ["bodyPart"],
      select: { bodyPart: true },
      orderBy: { bodyPart: "asc" },
    }),
  ]);

  // Both trees are rendered: CSS picks one, so a desktop never flashes the
  // phone form before hydration.
  return (
    <>
      <div className="lg:hidden">
        <NewWorkoutForm />
      </div>
      <div className="hidden lg:block">
        <NewWorkoutDesk
          templates={templates.map((t) => ({ id: t.id, name: t.name, exerciseCount: t._count.exercises }))}
          bodyParts={bodyParts.map((b) => b.bodyPart)}
        />
      </div>
    </>
  );
}
