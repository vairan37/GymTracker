"use client";

import { useMemo } from "react";
import clsx from "clsx";
import { Check, Minus, Plus } from "lucide-react";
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
  BalanceList,
  GoalMeter,
  MAX_TIMES,
  MuscleBars,
  SimulationHelp,
  formatMinutes,
  useWeekPlan,
} from "../WeekSimulation";

/** Desktop « Simuler ma semaine »: the week (left), sets per muscle (centre), goal, balance and time (right). */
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
  const volumes = useMemo(() => weeklyMuscleSets(templates, plan), [templates, plan]);
  const balance = useMemo(() => muscleBalance(volumes), [volumes]);
  const sessions = sessionsPerWeekOf(plan);
  // Cardio has no set guideline: shown only when the week has some.
  const shown = volumes.filter((v) => v.slug !== "cardio" || v.sets > 0);
  const scale = Math.max(WEEKLY_SETS_MAX + 5, ...shown.map((v) => v.sets));
  const reached = sessions >= weeklyGoal;

  return (
    <div className="flex flex-col gap-4">
      <DesktopTopBar
        title="Simuler ma semaine"
        subtitle="Choisis tes séances et leur fréquence"
        actions={<SimulationHelp restSeconds={restSeconds} />}
      />
      {templates.length === 0 ? (
        <DeskCard>
          <p className="text-sm text-muted">Crée d&apos;abord un template : la simulation part de tes séances types.</p>
        </DeskCard>
      ) : (
        <div className="grid grid-cols-[260px_minmax(0,1fr)] items-start gap-4 xl:grid-cols-[280px_minmax(0,1fr)_260px]">
          <DeskCard title="Ma semaine type">
            <ul className="mt-3 flex flex-col gap-1.5">
              {templates.map((t) => {
                const times = plan[t.id] ?? 0;
                const on = times > 0;
                return (
                  <li key={t.id} className="flex items-center gap-2.5 rounded-xl bg-surface p-2.5 text-sm">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={(e) => toggle(t.id, e.target.checked)}
                      aria-label={`Compter ${t.name}`}
                      className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                    />
                    <span className="min-w-0 flex-1">
                      <span className={clsx("block truncate font-medium", !on && "text-muted")}>{t.name}</span>
                      <span className="block text-[11px] text-muted">~{formatMinutes(sessionMinutes(t, restSeconds))}</span>
                    </span>
                    <span className={clsx("flex shrink-0 items-center gap-1", !on && "opacity-40")}>
                      <button
                        type="button"
                        aria-label={`Une fois de moins ${t.name}`}
                        disabled={!on}
                        onClick={() => setTimes(t.id, times - 1)}
                        className="grid h-6 w-6 place-items-center rounded-lg bg-panel text-muted"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center font-heading text-xs font-bold tabular-nums">{times}×</span>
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

          <DeskCard title="Séries par muscle / semaine" aside={`zone idéale ${WEEKLY_SETS_MIN}–${WEEKLY_SETS_MAX}`}>
            <MuscleBars shown={shown} scale={scale} />
          </DeskCard>

          <div className="col-span-2 grid grid-cols-3 items-start gap-4 xl:col-span-1 xl:grid-cols-1">
            <DeskCard title="Objectif">
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-heading text-[26px] font-extrabold tabular-nums">
                  {sessions} / {weeklyGoal}
                </span>
                {reached && <Check className="h-5 w-5 text-emerald-600" strokeWidth={3} />}
              </div>
              <span className="text-xs text-muted">séances par semaine</span>
              <GoalMeter sessions={sessions} goal={weeklyGoal} bare />
            </DeskCard>
            <DeskCard title="Équilibre">
              {balance.length > 0 ? (
                <BalanceList balance={balance} />
              ) : (
                <p className="mt-2 text-sm text-muted">Rien à comparer cette semaine.</p>
              )}
            </DeskCard>
            <DeskCard title="Temps">
              <div className="mt-1.5 font-heading text-[26px] font-extrabold">
                {formatMinutes(weeklyMinutes(templates, plan, restSeconds))}
              </div>
              <span className="text-xs text-muted">par semaine</span>
            </DeskCard>
          </div>
        </div>
      )}
    </div>
  );
}
