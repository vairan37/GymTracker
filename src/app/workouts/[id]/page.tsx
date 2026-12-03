import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { pickSetPlan } from "@/lib/sets";
import { WorkoutEditor } from "@/components/workouts/WorkoutEditor";
import { WorkoutEditorDesk } from "@/components/workouts/desktop/WorkoutEditorDesk";
import { secondaryMusclesOf } from "@/lib/templates";

export default async function WorkoutDetailPage({
  params,
}: PageProps<"/workouts/[id]">) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const [user, workout, bodyParts] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { restSeconds: true },
    }),
    prisma.workout.findFirst({
      where: { id, userId },
      include: {
        exercises: {
          orderBy: { order: "asc" },
          include: { exercise: true },
        },
      },
    }),
    // The desktop catalogue's « Suggérer par muscles » chips (as on /suggest).
    prisma.exercise.findMany({ distinct: ["bodyPart"], select: { bodyPart: true }, orderBy: { bodyPart: "asc" } }),
  ]);

  if (!workout) notFound();

  const data = {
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
        secondaryMuscles: secondaryMusclesOf(we.exercise.secondaryMuscles),
      },
    })),
    restSeconds: user?.restSeconds ?? 90,
  };

  return (
    <>
      <div className="lg:hidden">
        <WorkoutEditor workout={data} />
      </div>
      <div className="hidden lg:block">
        <WorkoutEditorDesk workout={data} bodyParts={bodyParts.map((b) => b.bodyPart)} />
      </div>
    </>
  );
}
