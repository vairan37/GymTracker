"use client";

import { useMemo } from "react";
import {
  BUCKET_UNIT_LABELS,
  EQUIPMENT_GROUPS,
  currentWeekProgress,
  equipmentGroupSplit,
  muscleLabel,
  sessionSummaries,
  sessionsByBucket,
  timeBuckets,
  volumeByBucket,
  weeklyGoalHistory,
  withCardioSessions,
  type EquipmentGroupKey,
  type GoalWeek,
} from "@/lib/stats";
import { useStatsView } from "../StatsDataProvider";
import { StatCard } from "../StatCard";
import { EmptyState } from "../EmptyState";
import { StatsRadialChart } from "../charts/StatsRadialChart";
import { StatsBarChart } from "../charts/StatsBarChart";
import { StatsAreaChart } from "../charts/StatsAreaChart";
import { StatsDonutChart } from "../charts/StatsDonutChart";
import { NEUTRAL_SERIES_COLOR, chartColor } from "../charts/series";
import { formatDayDate, formatVolume, volumeAxis } from "../format";
import { CardioSummary } from "./CardioSummary";
import { formatCardioTotal } from "@/lib/trackMode";

/** Goal history bar colors: reached, missed, week still running. */
export const GOAL_COLORS = { reached: chartColor(1), missed: NEUTRAL_SERIES_COLOR, inProgress: "var(--neutral-300)" };

/**
 * Equipment categories keep their color and their place whatever the
 * period: drawn in EQUIPMENT_GROUPS order with the ring colors (--ring-N,
 * ordered so neighbors on the donut stay distinct); "Autres" is neutral.
 */
export const EQUIPMENT_COLORS = Object.fromEntries(
  EQUIPMENT_GROUPS.map((g, i) => [g.key, g.key === "autres" ? NEUTRAL_SERIES_COLOR : `var(--ring-${i + 1})`])
);

export function SessionsOverview() {
  const { rows, allRows, cardioRows, allCardioRows, range, buckets, bucketUnit, firstDay, today, dataset } = useStatsView();
  const bw = dataset.user.bodyWeightKg;
  const unit = dataset.user.units;
  const goal = dataset.user.weeklyGoal;

  const data = useMemo(() => {
    // Cardio-only sessions count too (goal, history); volume stays lifts only.
    const sessions = withCardioSessions(sessionSummaries(rows, bw), cardioRows);
    const allSessions = withCardioSessions(sessionSummaries(allRows, bw), allCardioRows);
    return {
      sessions,
      // "Cette semaine" is the current Paris week, whatever the period.
      thisWeek: currentWeekProgress(allSessions, goal, today),
      // Whole weeks: the period may start mid-week, so its own sessions
      // would cut the first week short and make it look missed.
      goalWeeks: weeklyGoalHistory(allSessions, goal, timeBuckets(range, "week", firstDay), today),
      perBucket: sessionsByBucket(sessions, buckets),
      volume: volumeByBucket(rows, buckets, bw),
      equipment: equipmentGroupSplit(rows),
    };
  }, [rows, allRows, cardioRows, allCardioRows, range, buckets, firstDay, today, bw, goal]);

  const goalCard = (
    <StatCard title="Objectif de la semaine">
      <div className="grid grid-cols-[auto_1fr] items-center gap-4">
        <StatsRadialChart
          title="Séances cette semaine"
          summary={`${data.thisWeek.sessions} séance${data.thisWeek.sessions > 1 ? "s" : ""} sur ${goal} cette semaine.`}
          value={data.thisWeek.sessions}
          target={goal}
          caption="séances"
          size={120}
        />
        <p className="text-sm text-muted">
          {data.thisWeek.sessions >= goal
            ? "Objectif atteint cette semaine."
            : `Encore ${goal - data.thisWeek.sessions} séance${goal - data.thisWeek.sessions > 1 ? "s" : ""} pour atteindre ton objectif.`}
          <br />
          <span className="text-xs">Objectif modifiable dans Réglages.</span>
        </p>
      </div>
    </StatCard>
  );

  if (dataset.sets.length === 0) {
    return (
      <div className="space-y-3">
        {goalCard}
        <EmptyState />
      </div>
    );
  }
  if (data.sessions.length === 0) {
    return (
      <div className="space-y-3">
        {goalCard}
        <EmptyState message="Aucune séance sur cette période" detail="Choisis une période plus longue pour voir ton historique." />
      </div>
    );
  }

  const unitLabel = BUCKET_UNIT_LABELS[bucketUnit];
  const totalVolume = data.volume.reduce((s, b) => s + b.value, 0);
  const axis = volumeAxis(Math.max(0, ...data.volume.map((b) => b.value)), unit);

  return (
    <div className="space-y-3">
      {goalCard}

      <StatCard title="Semaines">
        <GoalWeeksChart goalWeeks={data.goalWeeks} goal={goal} />
      </StatCard>

      {/* Per week it would repeat the goal history above: only for days and months. */}
      {bucketUnit !== "week" && (
        <StatCard title="Séances">
          <StatsBarChart
            title={`Séances ${unitLabel}`}
            summary={`${data.sessions.length} séance${data.sessions.length > 1 ? "s" : ""} sur la période.`}
            data={data.perBucket}
            xKey="label"
            series={[{ key: "value", label: "Séances" }]}
            format={(v) => `${v} séance${v > 1 ? "s" : ""}`}
            integer
          />
        </StatCard>
      )}

      <StatCard title="Volume">
        <StatsAreaChart
          title={`Volume ${unitLabel} (${axis.unit})`}
          summary={`Volume total de ${formatVolume(totalVolume, unit)} sur la période, ${unitLabel}.`}
          data={data.volume}
          xKey="label"
          series={[{ key: "value", label: "Volume" }]}
          format={(v) => formatVolume(v, unit)}
          axisFormat={axis.format}
        />
      </StatCard>

      <StatCard title="Équipement">
        <EquipmentDonut equipment={data.equipment} />
      </StatCard>

      {cardioRows.length > 0 && (
        <StatCard title="Cardio et gainage">
          <CardioSummary rows={cardioRows} />
        </StatCard>
      )}

      <StatCard title="Historique">
        <ul className="divide-y divide-border">
          {data.sessions.map((s) => (
            <li key={s.workoutId} className="flex items-start justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="font-semibold">{formatDayDate(s.day)}</p>
                <p className="truncate text-sm text-muted">
                  {[s.name, musclesText(s.muscles.map(muscleLabel)), cardioText(s)]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <div className="shrink-0 text-right">
                <p className="font-mono text-sm font-semibold tabular-nums">
                  {(s.volume === 0 && formatCardioTotal(s.cardioSec, s.cardioKm)) || formatVolume(s.volume, unit)}
                </p>
                <p className="text-xs text-muted">
                  {s.sets} série{s.sets > 1 ? "s" : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </StatCard>
    </div>
  );
}

/** "Pectoraux, Triceps, Épaules +2". */
function musclesText(labels: string[]): string {
  return labels.length <= 3 ? labels.join(", ") : `${labels.slice(0, 3).join(", ")} +${labels.length - 3}`;
}

export function Legend({ color, label }: { color: string; label: string }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: color }} />
      {label}
    </li>
  );
}

/** Sessions per week against the goal, colored reached / missed / in progress. */
export function GoalWeeksChart({ goalWeeks, goal, height }: { goalWeeks: GoalWeek[]; goal: number; height?: number }) {
  const finished = goalWeeks.filter((w) => !w.inProgress);
  const reached = finished.filter((w) => w.reached).length;
  return (
    <>
      <StatsBarChart
        title={`Séances par semaine (objectif ${goal})`}
        summary={`Objectif atteint ${reached} semaine${reached > 1 ? "s" : ""} sur ${finished.length} terminée${finished.length > 1 ? "s" : ""}.`}
        data={goalWeeks}
        xKey="label"
        series={[{ key: "sessions", label: "Séances" }]}
        barColor={(w) => {
          return w.inProgress ? GOAL_COLORS.inProgress : w.reached ? GOAL_COLORS.reached : GOAL_COLORS.missed;
        }}
        reference={{ value: goal, label: `objectif ${goal}` }}
        format={(v) => `${v} séance${v > 1 ? "s" : ""}`}
        integer
        height={height}
      />
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <Legend color={GOAL_COLORS.reached} label="Atteinte" />
        <Legend color={GOAL_COLORS.missed} label="Manquée" />
        <Legend color={GOAL_COLORS.inProgress} label="En cours" />
      </ul>
    </>
  );
}

/** Sets per equipment category, in a fixed order and color. */
export function EquipmentDonut({ equipment }: { equipment: { key: EquipmentGroupKey; label: string; sets: number }[] }) {
  const totalSets = equipment.reduce((s, e) => s + e.sets, 0);
  return (
    <StatsDonutChart
      title="Séries par équipement"
      summary={`Séries par équipement : ${equipment
        .filter((e) => e.sets > 0)
        .map((e) => `${e.label} ${Math.round((e.sets / Math.max(1, totalSets)) * 100)} %`)
        .join(", ")}.`}
      slices={equipment.map((e) => ({ key: e.key, label: e.label, value: e.sets, color: EQUIPMENT_COLORS[e.key] }))}
      centerLabel="séries"
      keepOrder
      format={(v) => String(v)}
    />
  );
}

/** "45 min · 5 km de cardio", or nothing without any. */
function cardioText(s: { cardioSec: number; cardioKm: number | null }): string {
  const total = formatCardioTotal(s.cardioSec, s.cardioKm);
  return total && `${total} de cardio`;
}
