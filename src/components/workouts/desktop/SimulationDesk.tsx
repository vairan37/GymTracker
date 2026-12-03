"use client";

import { useMemo } from "react";
import Link from "next/link";
import clsx from "clsx";
import { Check, Minus, Plus, X } from "lucide-react";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { DeskCard } from "@/components/desktop/DeskCard";
import {
  WEEKLY_SETS_MAX,
  WEEKLY_SETS_MIN,
  muscleBalance,
  sessionMinutes,
  sessionsPerWeekOf,
  weeklyMinutes,
  weeklyMuscleSets,
  type SimTemplate,
} from "@/lib/stats";
import {
  BalanceVersus,
  GoalMeter,
  MAX_TIMES,
  MuscleBars,
  SimulationHelp,
  formatMinutes,
  useWeekPlan,
} from "../WeekSimulation";

/** Desktop « Simuler ma semaine »: the week and goal (left), sets per muscle (right), then time per session and balance side by side. */
export function SimulationDesk({
  templates,
  restSeconds,
  weeklyGoal,
}: {
  templates: SimTemplate[];
  restSeconds: number;
  weeklyGoal: number;
}) {
  const { plan, setTimes, toggle } = useWeekPlan(templates);
  const volumes = useMemo(
    () => weeklyMuscleSets(templates, plan),
    [templates, plan],
  );
  const balance = useMemo(() => muscleBalance(volumes), [volumes]);
  const sessions = sessionsPerWeekOf(plan);
  // Cardio has no set guideline: shown only when the week has some.
  const shown = volumes.filter((v) => v.slug !== "cardio" || v.sets > 0);
  const scale = Math.max(WEEKLY_SETS_MAX + 5, ...shown.map((v) => v.sets));
  const reached = sessions >= weeklyGoal;
  // Time detail: each counted session, its length, how often, and its share of the week.
  const timeRows = templates.flatMap((t) => {
    const times = plan[t.id] ?? 0;
    if (times === 0) return [];
    const minutes = sessionMinutes(t, restSeconds);
    return [{ id: t.id, name: t.name, times, minutes, total: minutes * times }];
  });
  const totalMinutes = weeklyMinutes(templates, plan, restSeconds);
  const maxRow = Math.max(1, ...timeRows.map((r) => r.total));

  return (
    <div className="flex flex-col gap-4">
      <DesktopTopBar
        title="Simuler ma semaine"
        subtitle="Choisis tes séances et leur fréquence"
        actions={
          <div className="flex items-center gap-2">
            <SimulationHelp restSeconds={restSeconds} />
            <Link
              href="/workouts"
              className="flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-sm font-semibold text-muted hover:bg-surface hover:text-foreground"
            >
              <X className="h-4 w-4" />
              Quitter la simulation
            </Link>
          </div>
        }
      />
      {templates.length === 0 ? (
        <DeskCard>
          <p className="text-sm text-muted">
            Crée d&apos;abord un template : la simulation part de tes séances
            types.
          </p>
        </DeskCard>
      ) : (
        <>
          <div className="grid grid-cols-[280px_minmax(0,1fr)] gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
            <div className="flex flex-col gap-4">
              <DeskCard title="Ma semaine type">
                <ul className="mt-3 flex flex-col gap-1.5">
                  {templates.map((t) => {
                    const times = plan[t.id] ?? 0;
                    const on = times > 0;
                    return (
                      <li
                        key={t.id}
                        className="flex items-center gap-2.5 rounded-xl bg-surface p-2.5 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={(e) => toggle(t.id, e.target.checked)}
                          aria-label={`Compter ${t.name}`}
                          className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                        />
                        <span className="min-w-0 flex-1">
                          <span
                            className={clsx(
                              "block truncate font-medium",
                              !on && "text-muted",
                            )}
                          >
                            {t.name}
                          </span>
                        </span>
                        <span
                          className={clsx(
                            "flex shrink-0 items-center gap-1",
                            !on && "opacity-40",
                          )}
                        >
                          <button
                            type="button"
                            aria-label={`Une fois de moins ${t.name}`}
                            disabled={!on}
                            onClick={() => setTimes(t.id, times - 1)}
                            className="grid h-6 w-6 place-items-center rounded-lg bg-panel text-muted"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-7 text-center font-heading text-xs font-bold tabular-nums">
                            {times}×
                          </span>
                          <button
                            type="button"
                            aria-label={`Une fois de plus ${t.name}`}
                            disabled={!on || times >= MAX_TIMES}
                            onClick={() => setTimes(t.id, times + 1)}
                            className="grid h-6 w-6 place-items-center rounded-lg bg-panel text-muted disabled:opacity-40"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </DeskCard>
              <DeskCard title="Objectif" className="flex-1">
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="font-heading text-[26px] font-extrabold tabular-nums">
                    {sessions} / {weeklyGoal}
                  </span>
                  {reached && (
                    <Check
                      className="h-5 w-5 text-emerald-600"
                      strokeWidth={3}
                    />
                  )}
                </div>
                <span className="text-xs text-muted">séances par semaine</span>
                <GoalMeter sessions={sessions} goal={weeklyGoal} bare />
              </DeskCard>
            </div>
            <DeskCard
              title="Séries par muscle / semaine"
              aside={`zone idéale ${WEEKLY_SETS_MIN}–${WEEKLY_SETS_MAX}`}
            >
              <MuscleBars shown={shown} scale={scale} />
            </DeskCard>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <DeskCard
              title="Temps par séance"
              aside={`${formatMinutes(totalMinutes)} par semaine`}
            >
              {timeRows.length === 0 ? (
                <p className="mt-2 text-sm text-muted">
                  Coche une séance pour voir son temps.
                </p>
              ) : (
                <ul className="mt-3 flex flex-col gap-3">
                  {timeRows.map((r) => (
                    <li key={r.id} className="text-sm">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate font-medium">
                          {r.name}
                        </span>
                        <span className="shrink-0 font-heading font-bold tabular-nums">
                          {formatMinutes(r.total)}
                        </span>
                      </div>
                      <div className="mt-0.5 flex items-center gap-3">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface">
                          <div
                            className="h-full rounded-full bg-accent"
                            style={{ width: `${(r.total / maxRow) * 100}%` }}
                          />
                        </div>
                        <span className="w-28 shrink-0 text-right text-[11px] text-muted tabular-nums">
                          {r.times}× ~{formatMinutes(r.minutes)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </DeskCard>
            <DeskCard title="Équilibre">
              {balance.length > 0 ? (
                <BalanceVersus balance={balance} />
              ) : (
                <p className="mt-2 text-sm text-muted">
                  Rien à comparer cette semaine.
                </p>
              )}
            </DeskCard>
          </div>
        </>
      )}
    </div>
  );
}
