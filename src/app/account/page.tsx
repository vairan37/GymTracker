import Link from "next/link";
import { redirect } from "next/navigation";
import { Settings } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { nameFromEmail } from "@/lib/user";
import { volumeOf, isoDate } from "@/lib/stats";
import { getUserSetLogs } from "@/lib/server/userSetLogs";
import { ActivityGrid } from "@/components/account/ActivityGrid";

export const dynamic = "force-dynamic";

const WEEKDAY_SHORT = ["L", "M", "M", "J", "V", "S", "D"];
const MONTH_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const dateLongFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export default async function AccountPage() {
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, createdAt: true, weeklyGoal: true, units: true, bodyWeightKg: true },
  });
  if (!user) redirect("/login");

  const [sessions, logs] = await Promise.all([
    prisma.workout.findMany({ where: { userId, isTemplate: false }, select: { name: true } }),
    getUserSetLogs(userId),
  ]);

  const { name, initials } = nameFromEmail(user.email);
  const memberSince = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(user.createdAt);

  // Contribution heatmap: 52 weeks of daily logged volume.
  const dayVolume = new Map<string, number>();
  const daySets = new Map<string, number>();
  for (const l of logs) {
    const key = isoDate(l.day);
    dayVolume.set(key, (dayVolume.get(key) ?? 0) + volumeOf(l, user.bodyWeightKg));
    daySets.set(key, (daySets.get(key) ?? 0) + 1);
  }
  const today = new Date();
  const dow = (today.getDay() + 6) % 7;
  const monday = new Date(today);
  monday.setDate(today.getDate() - dow);
  const rangeWeeks = 51;
  const gridStart = new Date(monday);
  gridStart.setDate(monday.getDate() - rangeWeeks * 7);
  const totalWeeks = rangeWeeks + 1;
  const monthAgo = new Date(today);
  monthAgo.setDate(monthAgo.getDate() - 30);
  const monthAgoIso = isoDate(monthAgo);
  const monthMax = Math.max(1, ...[...dayVolume.entries()].filter(([d]) => d >= monthAgoIso).map(([, v]) => v));

  const contribDays: { key: string; title: string; bg: string }[] = [];
  let contribCount = 0;
  for (let w = 0; w < totalWeeks; w++) {
    for (let d = 0; d < 7; d++) {
      const day = new Date(gridStart);
      day.setDate(gridStart.getDate() + w * 7 + d);
      const iso = isoDate(day);
      const vol = dayVolume.get(iso) ?? 0;
      const sets = daySets.get(iso) ?? 0;
      if (sets > 0) contribCount++;
      const ratio = vol / monthMax;
      let bg = "var(--neutral-200)";
      if (ratio > 0.66) bg = "var(--accent-700)";
      else if (ratio > 0.33) bg = "var(--accent)";
      else if (ratio > 0) bg = "var(--accent-200)";
      else if (sets > 0) bg = "var(--accent-200)"; // activity with no known load (bodyweight, weight not set)
      contribDays.push({
        key: iso + "-" + w + "-" + d,
        title:
          dateLongFormatter.format(day) +
          (vol ? ` · ${Math.round(vol)} ${user.units} de volume` : sets ? ` · ${sets} série${sets > 1 ? "s" : ""}` : ""),
        bg,
      });
    }
  }
  const weekLabels = Array.from({ length: totalWeeks }, (_, w) => {
    const wd = new Date(gridStart);
    wd.setDate(gridStart.getDate() + w * 7);
    return { key: w, label: wd.getDate() <= 7 || w === 0 ? MONTH_SHORT[wd.getMonth()] : "" };
  });

  const workoutCounts = new Map<string, number>();
  for (const s of sessions) workoutCounts.set(s.name, (workoutCounts.get(s.name) ?? 0) + 1);
  let favWorkoutName = "—";
  let favWorkoutCount = 0;
  for (const [n, c] of workoutCounts) if (c > favWorkoutCount) { favWorkoutName = n; favWorkoutCount = c; }

  const exerciseSetCounts = new Map<string, { name: string; count: number }>();
  const muscleTotals = new Map<string, number>();
  let muscleGrandTotal = 0;
  for (const l of logs) {
    const cur = exerciseSetCounts.get(l.exerciseId) ?? { name: l.exerciseName, count: 0 };
    cur.count++;
    exerciseSetCounts.set(l.exerciseId, cur);
    muscleTotals.set(l.target, (muscleTotals.get(l.target) ?? 0) + 1);
    muscleGrandTotal++;
  }
  let favExerciseName = "—";
  let favExerciseCount = 0;
  for (const { name: n, count } of exerciseSetCounts.values()) {
    if (count > favExerciseCount) { favExerciseName = n; favExerciseCount = count; }
  }
  let favMuscleName = "—";
  let favMuscleSets = 0;
  for (const [m, c] of muscleTotals) if (c > favMuscleSets) { favMuscleName = m; favMuscleSets = c; }
  const favMusclePct = muscleGrandTotal ? Math.round((favMuscleSets / muscleGrandTotal) * 100) + "%" : "—";

  return (
    <div className="mx-auto max-w-lg px-4 pb-8">
      <div className="flex items-center justify-between pt-4">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-accent font-heading text-lg font-extrabold text-accent-foreground">
            {initials}
          </div>
          <div>
            <div className="font-heading text-base font-extrabold">{name}</div>
            <div className="text-xs text-muted">Membre depuis {memberSince}</div>
          </div>
        </div>
        <Link
          href="/settings"
          aria-label="Paramètres"
          className="flex h-[34px] w-[34px] items-center justify-center rounded-full bg-surface"
        >
          <Settings className="h-4 w-4" />
        </Link>
      </div>

      <div className="mt-4 flex items-baseline justify-between">
        <h2 className="text-xs font-heading font-bold uppercase tracking-wide text-muted">Activité</h2>
        <span className="text-xs text-muted">{contribCount} séances</span>
      </div>
      <div className="mt-2 flex gap-1.5 overflow-x-auto no-scrollbar">
        <div className="flex flex-none flex-col gap-[3px] pt-[19px]">
          {WEEKDAY_SHORT.map((l, i) => (
            <div key={i} className="flex h-4 w-3.5 items-center text-[9px] text-muted">
              {l}
            </div>
          ))}
        </div>
        <div className="flex-1 overflow-x-auto no-scrollbar" dir="rtl">
          <div className="mb-1 flex gap-[3px]" dir="ltr" style={{ width: "max-content" }}>
            {weekLabels.map((w) => (
              <div key={w.key} className="w-4 flex-none text-[9px] text-muted">
                {w.label}
              </div>
            ))}
          </div>
          <ActivityGrid days={contribDays} />
        </div>
      </div>
      <div className="mt-2 flex items-center justify-end gap-1">
        <span className="text-[10px] text-muted">Moins</span>
        <div className="h-3.5 w-3.5 rounded bg-neutral-200" />
        <div className="h-3.5 w-3.5 rounded bg-accent-200" />
        <div className="h-3.5 w-3.5 rounded bg-accent" />
        <div className="h-3.5 w-3.5 rounded bg-accent-700" />
        <span className="text-[10px] text-muted">Plus</span>
      </div>

      <div className="mt-4 grid grid-cols-2 overflow-hidden rounded-lg border border-border">
        <div className="border-r border-border p-3 text-center">
          <div className="font-heading text-lg font-extrabold">{sessions.length}</div>
          <div className="text-[10px] text-muted">Séances</div>
        </div>
        <div className="p-3 text-center">
          <div className="font-heading text-lg font-extrabold">{user.weeklyGoal}/sem</div>
          <div className="text-[10px] text-muted">Objectif</div>
        </div>
      </div>

      <h2 className="mt-6 mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">Habitudes</h2>
      <div className="flex flex-col gap-2">
        <HabitCard kicker="Séance favorite" title={favWorkoutName} value={favWorkoutCount ? favWorkoutCount + "x" : "—"} />
        <HabitCard kicker="Exercice favori" title={favExerciseName} value={favExerciseCount ? favExerciseCount + " séries" : "—"} />
        <HabitCard kicker="Groupe musculaire favori" title={favMuscleName} value={favMusclePct} />
      </div>
    </div>
  );
}

function HabitCard({ kicker, title, value }: { kicker: string; title: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg bg-accent-100 p-4">
      <div>
        <span className="text-xs font-semibold uppercase tracking-wide text-accent-700">{kicker}</span>
        <div className="mt-0.5 font-heading text-base font-bold">{title}</div>
      </div>
      <span className="font-heading text-lg font-extrabold text-accent">{value}</span>
    </div>
  );
}
