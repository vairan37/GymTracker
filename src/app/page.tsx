import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { nameFromEmail } from "@/lib/user";
import {
  volumeOf,
  computeStreakWeeks,
  loggedSessionDays,
  inRange,
  latestPrInRange,
  periodRange,
} from "@/lib/stats";
import { formatParisDate, weekStrip } from "@/lib/dates";
import { getUserSetLogs } from "@/lib/server/userSetLogs";
import { StartWorkoutButton } from "@/components/workouts/StartWorkoutButton";
import { SIDE_LABELS } from "@/lib/sets";
import { Suspense } from "react";
import Link from "next/link";
import { currentWeekProgress } from "@/lib/stats";
import { lastDoneByTemplate, templateMuscles } from "@/lib/templates";
import { formatDaysAgo } from "@/lib/dates";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { PeriodSelector } from "@/components/stats/PeriodSelector";
import { WeekDots } from "@/components/home/desktop/WeekDots";
import { TemplateTiles } from "@/components/home/desktop/TemplateTiles";
import { HomeDashboard } from "@/components/home/desktop/HomeDashboard";

export const dynamic = "force-dynamic";

const WEEKDAY_SHORT = ["L", "M", "M", "J", "V", "S", "D"];

export default async function HomePage() {
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, units: true, weeklyGoal: true, bodyWeightKg: true },
  });
  if (!user) redirect("/login");

  const [templates, sessions, logs] = await Promise.all([
    prisma.workout.findMany({
      where: { userId, isTemplate: true },
      // The order set on the "Séances" page, then oldest first as before.
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      include: {
        _count: { select: { exercises: true } },
        // Muscles of the desktop tiles.
        exercises: { select: { exercise: { select: { target: true, bodyPart: true } } } },
      },
    }),
    prisma.workout.findMany({
      where: { userId, isTemplate: false },
      select: { id: true, name: true, date: true, createdAt: true, sourceId: true },
    }),
    getUserSetLogs(userId),
  ]);

  const { name } = nameFromEmail(user.email);
  const today = new Date();
  const sessionDays = sessions.map((s) => s.date ?? s.createdAt);
  // Days and weeks on a Paris wall clock (the server runs in UTC).
  const weekDays = weekStrip(sessionDays, today).map((d, i) => ({ ...d, label: WEEKDAY_SHORT[i] }));

  // Only sessions with a logged set: an empty started one would stretch the streak.
  const streakWeeks = computeStreakWeeks(loggedSessionDays(sessions, logs), user.weeklyGoal, today);
  // The same 30 Paris days as the stats' "30j" period.
  const last30d = periodRange("30j", today);
  const sessionsLast30d = sessionDays.filter((d) => inRange(d, last30d)).length;
  const totalVolume = logs.reduce((acc, l) => acc + volumeOf(l, user.bodyWeightKg), 0);
  // Same "dernier PR" as the stats: an exercise's first session is a baseline, not a PR.
  const recentPr = latestPrInRange(logs, periodRange("tout", today), user.bodyWeightKg);
  const nextTemplate = templates[0];

  // Desktop only (the block is hidden below lg).
  const weekDone = currentWeekProgress(sessionDays.map((day) => ({ day })), user.weeklyGoal, today).sessions;
  const lastDone = lastDoneByTemplate(sessions);
  const tiles = templates.map((t) => ({
    id: t.id,
    name: t.name,
    muscles: templateMuscles(t.exercises.map((e) => e.exercise)),
    exercises: t._count.exercises,
    lastDone: formatDaysAgo(lastDone.get(t.id), today),
  }));

  return (
    <>
      <div className="mx-auto max-w-lg px-4 pb-8 lg:hidden">
        <h1 className="pt-4 text-xl font-heading font-bold">Salut, {name}</h1>
        <span className="mt-2 inline-flex rounded-pill bg-accent-100 px-3 py-1 text-xs font-semibold text-accent-700">
          Série {streakWeeks} semaine{streakWeeks !== 1 ? "s" : ""}
        </span>

        <h2 className="mt-6 mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">
          Cette semaine
        </h2>
        <div className="flex overflow-hidden rounded-lg border border-border">
          {weekDays.map((d) => (
            <div key={d.key} className="flex flex-1 flex-col items-center gap-2 border-r border-border py-2 last:border-r-0">
              <span className="text-[10px] text-muted">{d.label}</span>
              <span
                className={clsxNum(d.isToday, d.has)}
              >
                {d.num}
              </span>
            </div>
          ))}
        </div>

        {nextTemplate && (
          <div className="mt-6 flex flex-col gap-2 rounded-lg bg-accent-100 p-4">
            <span className="text-xs font-semibold uppercase tracking-wide text-accent-700">Prochaine séance</span>
            <span className="font-heading text-lg font-bold">{nextTemplate.name}</span>
            <span className="text-sm text-muted">{nextTemplate._count.exercises} exercice(s)</span>
            <StartWorkoutButton
              workoutId={nextTemplate.id}
              isTemplate
              label="Démarrer la séance"
              className="w-full bg-accent text-center text-accent-foreground!"
            />
          </div>
        )}

        <h2 className="mt-6 mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">Aperçu</h2>
        <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-border">
          {[
            { label: "Séances (30j)", value: String(sessionsLast30d) },
            { label: "Volume total", value: (totalVolume / 1000).toFixed(1) + "t" },
            { label: "Série actuelle", value: streakWeeks + " sem." },
          ].map((c) => (
            <div key={c.label} className="border-r border-border p-3 text-center last:border-r-0">
              <div className="font-heading text-xl font-extrabold">{c.value}</div>
              <div className="mt-1 text-[10px] text-muted">{c.label}</div>
            </div>
          ))}
        </div>

        {recentPr && (
          <>
            <h2 className="mt-6 mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">
              Dernier record
            </h2>
            <div className="flex items-center justify-between rounded-lg bg-accent-100 p-4">
              <div>
                <span className="font-heading text-base font-bold">{recentPr.name}</span>
                <div className="text-sm text-muted">{formatParisDate(recentPr.day, { day: "numeric", month: "short" })}</div>
              </div>
              <span className="font-heading text-lg font-extrabold text-accent">
                {recentPr.side !== "both" && `${SIDE_LABELS[recentPr.side]} `}
                {recentPr.weight} {user.units}
              </span>
            </div>
          </>
        )}
      </div>

      <div className="hidden flex-col gap-4 lg:flex">
        <DesktopTopBar
          title={`Salut, ${name}`}
          subtitle={<WeekDots days={weekDays} done={weekDone} goal={user.weeklyGoal} />}
          actions={
            <>
              {/* PeriodSelector reads the URL's search params, which needs a Suspense boundary. */}
              <Suspense fallback={null}>
                <PeriodSelector />
              </Suspense>
              <Link
                href="/workouts/new"
                className="whitespace-nowrap rounded-pill bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
              >
                + Nouvelle<span className="hidden xl:inline"> séance</span>
              </Link>
            </>
          }
        />
        <HomeDashboard userId={userId} templates={<TemplateTiles tiles={tiles} />} />
      </div>
    </>
  );
}

function clsxNum(isToday: boolean, has: boolean) {
  const base = "flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold";
  if (isToday) return `${base} bg-accent text-accent-foreground`;
  if (has) return `${base} border-[1.5px] border-accent text-accent`;
  return `${base} text-foreground`;
}
