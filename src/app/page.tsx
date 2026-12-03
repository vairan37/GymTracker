import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { nameFromEmail } from "@/lib/user";
import {
  volumeOf,
  computeStreakWeeks,
  inRange,
  latestPrInRange,
  periodRange,
} from "@/lib/stats";
import { formatParisDate, weekStrip } from "@/lib/dates";
import { getUserSetLogs } from "@/lib/server/userSetLogs";
import { StartWorkoutButton } from "@/components/workouts/StartWorkoutButton";
import { SIDE_LABELS } from "@/lib/sets";
import { DesktopStats } from "@/components/home/DesktopStats";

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
      include: { _count: { select: { exercises: true } } },
    }),
    prisma.workout.findMany({
      where: { userId, isTemplate: false },
      select: { id: true, name: true, date: true, createdAt: true },
    }),
    getUserSetLogs(userId),
  ]);

  const { name } = nameFromEmail(user.email);
  const today = new Date();
  const sessionDays = sessions.map((s) => s.date ?? s.createdAt);
  // Days and weeks on a Paris wall clock (the server runs in UTC).
  const weekDays = weekStrip(sessionDays, today).map((d, i) => ({ ...d, label: WEEKDAY_SHORT[i] }));

  const streakWeeks = computeStreakWeeks(sessionDays, user.weeklyGoal, today);
  // The same 30 Paris days as the stats' "30j" period.
  const last30d = periodRange("30j", today);
  const sessionsLast30d = sessionDays.filter((d) => inRange(d, last30d)).length;
  const totalVolume = logs.reduce((acc, l) => acc + volumeOf(l, user.bodyWeightKg), 0);
  // Same "dernier PR" as the stats: an exercise's first session is a baseline, not a PR.
  const recentPr = latestPrInRange(logs, periodRange("tout", today), user.bodyWeightKg);
  const nextTemplate = templates[0];

  return (
    <div className="mx-auto max-w-lg px-4 pb-8 lg:grid lg:max-w-6xl lg:grid-cols-3 lg:items-start lg:gap-6">
      <div>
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

        {/* On desktop the stats overview on the right shows these figures. */}
        <div className="lg:hidden">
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
      </div>

      <div className="hidden lg:col-span-2 lg:block lg:pt-4">
        <DesktopStats userId={userId} />
      </div>
    </div>
  );
}

function clsxNum(isToday: boolean, has: boolean) {
  const base = "flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold";
  if (isToday) return `${base} bg-accent text-accent-foreground`;
  if (has) return `${base} border-[1.5px] border-accent text-accent`;
  return `${base} text-foreground`;
}
