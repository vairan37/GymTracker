import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { effectiveWeight } from "@/lib/stats";
import { Sparkline } from "@/components/history/Sparkline";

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

  type Session = {
    workoutId: string;
    workoutName: string;
    date: Date;
    maxWeight: number;
    volume: number;
    sets: number;
  };

  const sessions = new Map<string, Session>();
  for (const log of setLogs) {
    const workout = log.workoutExercise.workout;
    const key = workout.id;
    const date = workout.date ?? log.createdAt;
    const existing = sessions.get(key);
    const weight = effectiveWeight({ weight: log.weight, equipment: exercise.equipment }, user?.bodyWeightKg ?? null) ?? 0;
    const volume = (log.reps ?? 0) * weight;
    if (existing) {
      existing.maxWeight = Math.max(existing.maxWeight, weight);
      existing.volume += volume;
      existing.sets += 1;
    } else {
      sessions.set(key, {
        workoutId: workout.id,
        workoutName: workout.name,
        date,
        maxWeight: weight,
        volume,
        sets: 1,
      });
    }
  }

  const ordered = Array.from(sessions.values()).sort(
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
          <section className="mt-4 rounded-2xl border border-border bg-surface p-4">
            <h2 className="text-sm font-medium text-muted">Charge max par séance</h2>
            <div className="mt-2">
              <Sparkline
                values={ordered.map((s) => s.maxWeight)}
                dates={ordered.map((s) => s.date.toISOString())}
                unit="kg"
              />
            </div>
          </section>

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
