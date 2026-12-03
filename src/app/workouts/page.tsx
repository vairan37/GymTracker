import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { WorkoutsView, type WorkoutListItem } from "@/components/workouts/WorkoutsView";
import { formatParisDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

function formatDate(date: Date | null) {
  if (!date) return null;
  return formatParisDate(date, { day: "numeric", month: "short", year: "numeric" });
}

export default async function WorkoutsPage() {
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const workouts = await prisma.workout.findMany({
    where: { userId },
    // Templates in the order set in edit mode (ties: newest first, as before).
    orderBy: [{ isTemplate: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
    include: { _count: { select: { exercises: true } } },
  });

  const item = (w: (typeof workouts)[number]): WorkoutListItem => ({
    id: w.id,
    name: w.name,
    date: w.isTemplate ? null : formatDate(w.date),
    exercises: w._count.exercises,
  });

  return (
    <WorkoutsView
      templates={workouts.filter((w) => w.isTemplate).map(item)}
      sessions={workouts.filter((w) => !w.isTemplate).map(item)}
    />
  );
}
