import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { pickSetPlan } from "@/lib/sets";
import { WorkoutEditor } from "@/components/workouts/WorkoutEditor";
import { WorkoutEditorDesk } from "@/components/workouts/desktop/WorkoutEditorDesk";
import { secondaryMusclesOf } from "@/lib/templates";

export default async function WorkoutDetailPage({
  params,
  searchParams,
}: PageProps<"/workouts/[id]">) {
  const { id } = await params;
  // `?add=1`: just created from the phone form, open the exercise picker.
  const openPicker = (await searchParams).add === "1";
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const [user, workout] = await Promise.all([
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
        <WorkoutEditor workout={data} openPicker={openPicker} />
      </div>
      <div className="hidden lg:block">
        <WorkoutEditorDesk workout={data} />
      </div>
    </>
  );
}
