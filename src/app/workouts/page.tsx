import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { WorkoutsView, type WorkoutListItem } from "@/components/workouts/WorkoutsView";
import { WorkoutsDesk } from "@/components/workouts/desktop/WorkoutsDesk";
import { formatDaysAgoShort, formatParisDate } from "@/lib/dates";
import { lastDoneByTemplate, templateMuscles, toSimTemplate } from "@/lib/templates";
import { sessionMinutes } from "@/lib/stats";
import { formatDayDate } from "@/components/stats/format";

export const dynamic = "force-dynamic";

function formatDate(date: Date | null) {
  if (!date) return null;
  return formatParisDate(date, { day: "numeric", month: "short", year: "numeric" });
}

export default async function WorkoutsPage() {
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const [user, workouts] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { restSeconds: true } }),
    prisma.workout.findMany({
      where: { userId },
      // Templates in the order set in edit mode (ties: newest first, as before).
      orderBy: [{ isTemplate: "desc" }, { sortOrder: "asc" }, { createdAt: "desc" }],
      include: {
        _count: { select: { exercises: true } },
        // Desktop cards: muscles and estimated time.
        exercises: {
          select: {
            plannedSets: true,
            plannedSetType: true,
            dropSteps: true,
            dropScope: true,
            exercise: { select: { target: true, bodyPart: true, secondaryMuscles: true } },
          },
        },
      },
    }),
  ]);

  const item = (w: (typeof workouts)[number]): WorkoutListItem => ({
    id: w.id,
    name: w.name,
    date: w.isTemplate ? null : formatDate(w.date),
    exercises: w._count.exercises,
  });
  const templates = workouts.filter((w) => w.isTemplate);
  const sessions = workouts.filter((w) => !w.isTemplate);

  // Desktop only (the block is hidden below lg).
  const now = new Date();
  const restSeconds = user?.restSeconds ?? 90;
  const lastDone = lastDoneByTemplate(sessions);
  const deskTemplates = templates.map((t) => ({
    id: t.id,
    name: t.name,
    muscles: templateMuscles(t.exercises.map((e) => e.exercise)),
    exercises: t._count.exercises,
    minutes: sessionMinutes(toSimTemplate(t), restSeconds),
    lastDone: formatDaysAgoShort(lastDone.get(t.id), now),
  }));
  const deskSessions = sessions.map((s) => ({
    id: s.id,
    name: s.name,
    day: formatDayDate(s.date ?? s.createdAt),
    exercises: s._count.exercises,
  }));

  return (
    <>
      <div className="lg:hidden">
        <WorkoutsView templates={templates.map(item)} sessions={sessions.map(item)} />
      </div>
      <div className="hidden lg:block">
        <WorkoutsDesk templates={deskTemplates} sessions={deskSessions} />
      </div>
    </>
  );
}
