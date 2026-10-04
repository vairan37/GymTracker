import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { effectiveWeight, summarizeSets } from "@/lib/stats";
import { ExerciseProgressChart } from "@/components/history/ExerciseProgressChart";

export default async function ExerciseHistoryPage({
  params,
}: PageProps<"/history/[exerciseId]">) {
  const { exerciseId } = await params;
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const [user, exercise] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { bodyWeightKg: true } }),
    prisma.exercise.findUnique({
      where: { id: exerciseId },
      select: { id: true, name: true, equipment: true },
    }),
  ]);
  if (!exercise) notFound();

  const setLogs = await prisma.setLog.findMany({
    where: { workoutExercise: { exerciseId, workout: { userId } } },
    include: { workoutExercise: { include: { workout: true } } },
    orderBy: { createdAt: "asc" },
  });

  // Rows grouped per workout, then summarized: volume counts every drop
  // step, max / 1RM / PR read main steps only, sets counts distinct sets.
  const byWorkout = new Map<string, typeof setLogs>();
  for (const log of setLogs) {
    const rows = byWorkout.get(log.workoutExercise.workout.id);
    if (rows) rows.push(log);
    else byWorkout.set(log.workoutExercise.workout.id, [log]);
  }
  const weightOf = (log: (typeof setLogs)[number]) =>
    effectiveWeight({ weight: log.weight, equipment: exercise.equipment }, user?.bodyWeightKg ?? null) ?? 0;
  const sessions = Array.from(byWorkout.values(), (rows) => {
    const workout = rows[0].workoutExercise.workout;
    return {
      workoutId: workout.id,
      workoutName: workout.name,
      date: workout.date ?? rows[0].createdAt,
      ...summarizeSets(rows, weightOf),
    };
  });

  const ordered = sessions.sort(
    (a, b) => a.date.getTime() - b.date.getTime()
  );

  const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
  });

  return (
    <div className="mx-auto max-w-lg px-4 pb-8">
      <div className="flex items-center gap-3 pt-4">
        <Link href="/history" className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted">
          <ArrowLeft className="h-4 w-4" /> Retour
        </Link>
      </div>
      <h1 className="mt-3 text-xl font-heading font-bold">{exercise.name}</h1>

      {ordered.length === 0 ? (
        <p className="mt-6 text-center text-muted">Pas encore de données.</p>
      ) : (
        <>
          <ExerciseProgressChart
            sessions={ordered.map((s) => ({
              date: s.date.toISOString(),
              maxWeight: s.maxWeight,
              volume: s.volume,
              oneRepMax: s.oneRepMax,
              prByRange: s.prByRange,
            }))}
          />

          <ul className="mt-4 space-y-2">
            {[...ordered].reverse().map((s) => (
              <li
                key={s.workoutId}
                className="flex items-center justify-between rounded-xl border border-border bg-surface p-3"
              >
                <div>
                  <p className="font-medium">{dateFormatter.format(s.date)}</p>
                  <p className="text-sm text-muted">{s.workoutName}</p>
                </div>
                <div className="text-right text-sm">
                  <p className="font-semibold">{s.maxWeight} kg max</p>
                  <p className="text-muted">
                    {s.sets} série{s.sets > 1 ? "s" : ""} · {s.volume} kg volume
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
