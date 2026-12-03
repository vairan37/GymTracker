import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { WeekSimulation } from "@/components/workouts/WeekSimulation";
import { toSimTemplate } from "@/lib/templates";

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

  const simTemplates = templates.map(toSimTemplate);

  return (
    <WeekSimulation
      templates={simTemplates}
      restSeconds={user?.restSeconds ?? 90}
      weeklyGoal={user?.weeklyGoal ?? 4}
    />
  );
}
