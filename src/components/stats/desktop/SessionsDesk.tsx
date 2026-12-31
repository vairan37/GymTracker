"use client";

import { useMemo } from "react";
import { DeskCard } from "@/components/desktop/DeskCard";
import { KpiCard } from "@/components/desktop/KpiCard";
import {
  computeStreakWeeks,
  countSets,
  equipmentGroupSplit,
  exercisesBySession,
  filterRows,
  muscleLabel,
  periodTotals,
  prsBySession,
  sessionSummaries,
  cardioTotals,
  timeBuckets,
  weeklyGoalHistory,
  withCardioSessions,
  type DateRange,
  type PeriodKey,
} from "@/lib/stats";
import { formatCardioTotal } from "@/lib/trackMode";
import { CardioSummary } from "../sessions/CardioSummary";
import { trendPercent } from "@/lib/trend";
import { useStatsView } from "../StatsDataProvider";
import { EmptyState } from "../EmptyState";
import { EquipmentDonut, GoalWeeksChart } from "../sessions/SessionsOverview";
import { formatDayDate, formatVolume } from "../format";

const PERIOD_TEXT: Record<PeriodKey, string> = { "7j": "7 jours", "30j": "30 jours", "3m": "3 mois", tout: "tout" };

/** Desktop Séances: key figures, goal weeks and equipment, then the period's full history. */
export function SessionsDesk() {
  const { rows, allRows, cardioRows, allCardioRows, range, previous, period, firstDay, today, dataset } = useStatsView();
  const bw = dataset.user.bodyWeightKg;
  const unit = dataset.user.units;
  const goal = dataset.user.weeklyGoal;

  const data = useMemo(() => {
    // Cardio-only sessions count as sessions; volume stays lifts only.
    const allSessions = withCardioSessions(sessionSummaries(allRows, bw), allCardioRows);
    // Sessions with at least one set, like the history and the goal weeks below.
    const sessionDays = allSessions.map((s) => s.day);
    const liftSessions = (r: DateRange) => sessionSummaries(filterRows(allRows, r), bw).length;
    return {
      totals: periodTotals(allRows, sessionDays, range, previous, bw),
      // The average volume is over the sessions that have some.
      liftSessions: liftSessions(range),
      prevLiftSessions: previous ? liftSessions(previous) : null,
      sets: countSets(rows) + cardioTotals(cardioRows).sets,
      prevSets: previous
        ? countSets(filterRows(allRows, previous)) + cardioTotals(filterRows(allCardioRows, previous)).sets
        : null,
      // Whole weeks, from every session (see SessionsOverview).
      goalWeeks: weeklyGoalHistory(allSessions, goal, timeBuckets(range, "week", firstDay), today),
      equipment: equipmentGroupSplit(rows),
      sessions: withCardioSessions(sessionSummaries(rows, bw), cardioRows),
      exercises: withCardioExercises(exercisesBySession(rows), cardioRows),
      prs: prsBySession(allRows, bw),
      // Sessions with at least one set, like the chart below: an empty started session doesn't count.
      streak: computeStreakWeeks(sessionDays, goal, today),
    };
  }, [allRows, rows, allCardioRows, cardioRows, range, previous, firstDay, today, bw, goal]);

  if (dataset.sets.length === 0) return <EmptyState />;

  const { totals } = data;
  const { streak } = data;
  const over = previous ? `sur ${PERIOD_TEXT[period]}` : "au total";
  const average = data.liftSessions > 0 ? totals.volume / data.liftSessions : 0;
  const prevAverage =
    data.prevLiftSessions && totals.prevVolume != null ? totals.prevVolume / data.prevLiftSessions : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-4 gap-4">
        <KpiCard
          label="Séances"
          value={String(totals.sessions)}
          detail={over}
          trend={totals.prevSessions == null ? null : trendPercent(totals.sessions, totals.prevSessions)}
        />
        <KpiCard
          label="Série en cours"
          value={`${streak} sem.`}
          detail={`semaine${streak !== 1 ? "s" : ""} validée${streak !== 1 ? "s" : ""} d'affilée`}
        />
        <KpiCard
          label="Volume moyen"
          value={formatVolume(average, unit)}
          detail="par séance"
          trend={data.liftSessions > 0 && prevAverage != null ? trendPercent(average, prevAverage) : null}
        />
        <KpiCard
          label="Séries"
          value={String(data.sets)}
          detail={over}
          trend={data.prevSets == null ? null : trendPercent(data.sets, data.prevSets)}
        />
      </div>

      {data.sessions.length === 0 ? (
        <EmptyState message="Aucune séance sur cette période" detail="Choisis une période plus longue pour voir ton historique." />
      ) : (
        <>
          <div className="grid grid-cols-12 gap-4">
            <DeskCard title="Séances par semaine" aside={`objectif ${goal}`} className="col-span-7">
              <div className="mt-2">
                {/* Taller than on the phone: fills the row beside the equipment donut. */}
                <GoalWeeksChart goalWeeks={data.goalWeeks} goal={goal} height={270} />
              </div>
            </DeskCard>
            <DeskCard title="Équipement" aside="séries sur la période" className="col-span-5">
              <div className="mt-2">
                <EquipmentDonut equipment={data.equipment} />
              </div>
            </DeskCard>
          </div>

          {cardioRows.length > 0 && (
            <DeskCard title="Cardio et gainage" aside="sur la période">
              <div className="mt-2">
                <CardioSummary rows={cardioRows} />
              </div>
            </DeskCard>
          )}

          <DeskCard title="Historique" aside={`${data.sessions.length} séance${data.sessions.length > 1 ? "s" : ""}`}>
            <table className="mt-2 w-full text-sm">
              <thead>
                <tr className="text-left text-[11px] text-muted">
                  <th className="py-2 font-medium">Date</th>
                  <th className="py-2 font-medium">Séance</th>
                  <th className="py-2 font-medium">Muscles</th>
                  <th className="py-2 pl-3 text-right font-medium">Exercices</th>
                  <th className="py-2 pl-3 text-right font-medium">Séries</th>
                  <th className="py-2 pl-3 text-right font-medium">Volume</th>
                  <th className="py-2 pl-3 text-right font-medium">PR</th>
                </tr>
              </thead>
              <tbody>
                {data.sessions.map((s) => {
                  const prs = data.prs.get(s.workoutId) ?? 0;
                  return (
                    <tr key={s.workoutId} className="border-t border-border">
                      <td className="whitespace-nowrap py-2.5 text-muted">{formatDayDate(s.day)}</td>
                      <td className="max-w-0 truncate py-2.5 pl-3 font-semibold">{s.name}</td>
                      <td className="py-2.5 pl-3">
                        <span className="flex gap-1">
                          {s.muscles.slice(0, 3).map((m) => (
                            <span key={m} className="whitespace-nowrap rounded-pill bg-surface px-2 py-0.5 text-[11px]">
                              {muscleLabel(m)}
                            </span>
                          ))}
                        </span>
                      </td>
                      <td className="py-2.5 pl-3 text-right tabular-nums">{data.exercises.get(s.workoutId) ?? 0}</td>
                      <td className="py-2.5 pl-3 text-right tabular-nums">{s.sets}</td>
                      <td className="whitespace-nowrap py-2.5 pl-3 text-right tabular-nums">
                        {s.volume > 0 || !formatCardioTotal(s.cardioSec, s.cardioKm) ? (
                          <>
                            {formatVolume(s.volume, unit)}
                            {formatCardioTotal(s.cardioSec, s.cardioKm) && (
                              <span className="ml-1 text-muted">· {formatCardioTotal(s.cardioSec, s.cardioKm)}</span>
                            )}
                          </>
                        ) : (
                          <span className="text-muted">{formatCardioTotal(s.cardioSec, s.cardioKm)}</span>
                        )}
                      </td>
                      <td className="py-2.5 pl-3 text-right tabular-nums">
                        {prs > 0 ? <span className="font-semibold text-accent">{prs}</span> : <span className="text-muted">–</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </DeskCard>
        </>
      )}
    </div>
  );
}

/** Exercises per session, the duration exercises of each session added. */
function withCardioExercises(counts: Map<string, number>, cardio: readonly { workoutId: string; exerciseId: string }[]) {
  const extra = new Map<string, Set<string>>();
  for (const r of cardio) {
    const set = extra.get(r.workoutId) ?? new Set<string>();
    set.add(r.exerciseId);
    extra.set(r.workoutId, set);
  }
  const merged = new Map(counts);
  for (const [workoutId, ids] of extra) merged.set(workoutId, (merged.get(workoutId) ?? 0) + ids.size);
  return merged;
}
