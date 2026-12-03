import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { WeekSimulation } from "@/components/workouts/WeekSimulation";
import type { SimTemplate } from "@/lib/stats";

export const dynamic = "force-dynamic";

export default async function WeekSimulationPage() {
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const [user, templates] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { restSeconds: true, weeklyGoal: true } }),
    prisma.workout.findMany({
      where: { userId, isTemplate: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      include: {
        exercises: {
          orderBy: { order: "asc" },
          include: { exercise: { select: { target: true, bodyPart: true, secondaryMuscles: true } } },
        },
      },
    }),
  ]);

  const simTemplates: SimTemplate[] = templates.map((t) => ({
    id: t.id,
    name: t.name,
    exercises: t.exercises.map((we) => ({
      target: we.exercise.target,
      bodyPart: we.exercise.bodyPart,
      secondaryMuscles: Array.isArray(we.exercise.secondaryMuscles)
        ? we.exercise.secondaryMuscles.filter((m): m is string => typeof m === "string")
        : [],
      plannedSets: we.plannedSets,
      plannedSetType: we.plannedSetType,
      dropSteps: we.dropSteps,
      dropScope: we.dropScope,
    })),
  }));

  return (
    <WeekSimulation
      templates={simTemplates}
      restSeconds={user?.restSeconds ?? 90}
      weeklyGoal={user?.weeklyGoal ?? 4}
    />
  );
}
