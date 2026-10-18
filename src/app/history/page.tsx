import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { volumeOf, effectiveWeight, startOfWeek, isoDate } from "@/lib/stats";
import { getUserSetLogs } from "@/lib/server/userSetLogs";
import { isMainStep, sidesOf, SIDE_LABELS } from "@/lib/sets";
import { ProgressTabs } from "@/components/history/ProgressTabs";

export const dynamic = "force-dynamic";

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

export default async function HistoryPage() {
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const user = await prisma.user.findUnique({ where: { id: userId }, select: { units: true, bodyWeightKg: true } });
  if (!user) redirect("/login");

  const [exercises, logs] = await Promise.all([
    prisma.exercise.findMany({
      where: { workoutExercises: { some: { setLogs: { some: {} }, workout: { userId } } } },
      orderBy: { name: "asc" },
      select: { id: true, name: true, image: true, target: true },
    }),
    getUserSetLogs(userId),
  ]);

  // The latest main step per exercise; a unilateral one reads "G x / D y".
  const lastByExercise = new Map<string, { load: string; day: Date }>();
  for (const l of logs) {
    if (!isMainStep(l)) continue;
    const cur = lastByExercise.get(l.exerciseId);
    if (!cur || l.day >= cur.day) {
      const load = sidesOf(l)
        .map(({ side, weight }) => {
          const w = effectiveWeight({ weight, equipment: l.equipment }, user.bodyWeightKg) ?? "–";
          return side === "both" ? String(w) : `${SIDE_LABELS[side]} ${w}`;
        })
        .join(" / ");
      lastByExercise.set(l.exerciseId, { load, day: l.day });
    }
  }
  const historyExercises = exercises.map((ex) => {
    const last = lastByExercise.get(ex.id);
    return {
      id: ex.id,
      name: ex.name,
      image: ex.image,
      target: ex.target,
      lastLabel: last ? `${last.load} ${user.units} max · ${dateFormatter.format(last.day)}` : "",
    };
  });

  const totalVolume = logs.reduce((acc, l) => acc + volumeOf(l, user.bodyWeightKg), 0);
  const sessionIds = new Set(logs.map((l) => l.workoutId));
  const statOverview = [
    { label: "Volume total", value: (totalVolume / 1000).toFixed(1) + " t" },
    { label: "Séances", value: String(sessionIds.size) },
    { label: "Exercices suivis", value: String(historyExercises.length) },
  ];

  const today = new Date();
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const start = startOfWeek(today);
    start.setDate(start.getDate() - (7 - i) * 7);
    return start;
  });
  const volumeByWeek = new Map<string, number>();
  for (const l of logs) {
    const key = isoDate(startOfWeek(l.day));
    volumeByWeek.set(key, (volumeByWeek.get(key) ?? 0) + volumeOf(l, user.bodyWeightKg));
  }
  const weeklyValues = weeks.map((w) => volumeByWeek.get(isoDate(w)) ?? 0);
  const maxWeekly = Math.max(1, ...weeklyValues);
  const weeklyBars = weeks.map((w, i) => ({
    key: isoDate(w),
    heightPct: Math.round((weeklyValues[i] / maxWeekly) * 100),
    dateLabel: dateFormatter.format(w),
  }));

  return (
    <ProgressTabs
      historyExercises={historyExercises}
      statOverview={statOverview}
      weeklyBars={weeklyBars}
    />
  );
}
