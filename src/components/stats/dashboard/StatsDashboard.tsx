"use client";

import { useMemo } from "react";
import { SIDE_LABELS } from "@/lib/sets";
import {
  BUCKET_UNIT_LABELS,
  currentWeekProgress,
  exerciseSummaries,
  lastWorkedExerciseId,
  latestPrInRange,
  muscleGroupOf,
  muscleLabel,
  sessionSummaries,
  setsByZoneComparison,
  totalVolume,
  volumeByBucket,
} from "@/lib/stats";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { useStatsView } from "../StatsDataProvider";
import { StatCard } from "../StatCard";
import { KeyFigure } from "../KeyFigure";
import { EmptyState } from "../EmptyState";
import { SyncStatus } from "../SyncStatus";
import { StatsRadialChart } from "../charts/StatsRadialChart";
import { StatsRadarChart } from "../charts/StatsRadarChart";
import { StatsAreaChart } from "../charts/StatsAreaChart";
import { Sparkline } from "../charts/Sparkline";
import { formatLoad, formatShortDate, formatVolume } from "../format";

const PERIOD_EMPTY = "Rien sur cette période";

/**
 * The overview: small versions of the other tabs, each block one link to
 * its page. Mini charts are shape only (no axes, no tooltip, not focusable)
 * with an aria summary.
 */
export function StatsDashboard() {
  const { rows, allRows, range, buckets, bucketUnit, today, dataset } = useStatsView();
  const bw = dataset.user.bodyWeightKg;
  const unit = dataset.user.units;
  const goal = dataset.user.weeklyGoal;
  const chartHeight = useIsDesktop() ? 160 : 112;

  const data = useMemo(() => {
    const lastId = lastWorkedExerciseId(allRows);
    return {
      sessions: sessionSummaries(rows, bw).length,
      volume: totalVolume(rows, bw),
      pr: latestPrInRange(allRows, range, bw),
      thisWeek: currentWeekProgress(sessionSummaries(allRows, bw), goal, today),
      // Current period only: no comparison on the overview.
      zones: setsByZoneComparison(allRows, range, null),
      volumeSeries: volumeByBucket(rows, buckets, bw),
      // All time, whatever the period.
      lastExercise: lastId ? exerciseSummaries(allRows.filter((r) => r.exerciseId === lastId), bw)[0] : null,
    };
  }, [rows, allRows, range, buckets, today, bw, goal]);

  // Nothing logged at all: one empty state for the page, not five empty blocks.
  if (dataset.sets.length === 0) {
    return (
      <div className="space-y-3">
        <EmptyState />
        <SyncStatus className="justify-center" />
      </div>
    );
  }

  const { pr, thisWeek, zones, lastExercise } = data;
  const zoneSets = zones.reduce((s, z) => s + z.current, 0);
  const topZone = [...zones].sort((a, b) => b.current - a.current)[0];
  const unitLabel = BUCKET_UNIT_LABELS[bucketUnit];

  return (
    <div className="space-y-3">
      {/* 1. Key figures */}
      <div className="grid grid-cols-3 gap-2">
        <KeyFigure label="Séances" value={String(data.sessions)} detail="sur la période" href="/stats/seances" />
        <KeyFigure label="Volume" value={formatVolume(data.volume, unit)} detail="sur la période" href="/stats/seances" />
        {pr ? (
          <KeyFigure
            label="Dernier PR"
            value={formatLoad(pr.weight, unit)}
            detail={`${pr.name}${pr.side === "both" ? "" : ` (${SIDE_LABELS[pr.side]})`} · ${formatShortDate(pr.day)}`}
            href={`/stats/exercices/${encodeURIComponent(pr.exerciseId)}`}
          />
        ) : (
          <KeyFigure label="Dernier PR" value="–" detail="Aucun PR sur cette période" href="/stats/seances" />
        )}
      </div>

      {/* 2–4. Goal, muscles, volume: stacked on phones, one row on desktop. */}
      <div className="space-y-3 lg:grid lg:grid-cols-3 lg:gap-3 lg:space-y-0">
        {/* 2. Weekly goal */}
        <StatCard title="Objectif de la semaine" href="/stats/seances">
          <div className="flex items-center gap-4">
            <StatsRadialChart
              title="Séances cette semaine"
              summary={`${thisWeek.sessions} séance${thisWeek.sessions > 1 ? "s" : ""} sur ${goal} cette semaine.`}
              value={thisWeek.sessions}
              target={goal}
              mini
            />
            <p className="text-sm text-muted">
              {thisWeek.sessions >= goal
                ? "Objectif atteint cette semaine."
                : `Encore ${goal - thisWeek.sessions} séance${goal - thisWeek.sessions > 1 ? "s" : ""} cette semaine.`}
            </p>
          </div>
        </StatCard>

        <div className="grid grid-cols-2 gap-3 lg:col-span-2">
          {/* 3. Muscles */}
          <StatCard title="Muscles" href="/stats/muscles">
            <StatsRadarChart
              title="Séries par zone"
              summary={
                zoneSets === 0
                  ? "Aucune série sur la période."
                  : `${zoneSets} séries sur la période, surtout ${topZone.label.toLowerCase()} (${topZone.current}).`
              }
              data={zones}
              angleKey="label"
              series={[{ key: "current", label: "Séries" }]}
              mini
              height={chartHeight}
              isEmpty={zoneSets === 0}
              emptyMessage={PERIOD_EMPTY}
            />
          </StatCard>

          {/* 4. Volume */}
          <StatCard title="Volume" href="/stats/seances">
            <StatsAreaChart
              title={`Volume ${unitLabel}`}
              summary={`Volume de ${formatVolume(data.volume, unit)} sur la période, ${unitLabel}.`}
              data={data.volumeSeries}
              xKey="label"
              series={[{ key: "value", label: "Volume" }]}
              mini
              height={chartHeight}
              emptyMessage={PERIOD_EMPTY}
            />
          </StatCard>
        </div>
      </div>

      {/* 5. Last exercise worked, all time */}
      {lastExercise && (
        <StatCard title="Dernier exo" href={`/stats/exercices/${encodeURIComponent(lastExercise.exerciseId)}`}>
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold capitalize">{lastExercise.name}</p>
              <p className="text-sm text-muted">
                {muscleLabel(muscleGroupOf(dataset.exercises[lastExercise.exerciseId]))} · {formatShortDate(lastExercise.lastDay)}
              </p>
            </div>
            <Sparkline
              values={lastExercise.trend.slice(-10)}
              label={
                lastExercise.trend.length >= 2
                  ? `Charge sur les ${Math.min(10, lastExercise.trend.length)} dernières séances, de ${formatLoad(lastExercise.trend.slice(-10)[0], unit)} à ${formatLoad(lastExercise.lastLoad, unit)}`
                  : "Pas encore de tendance"
              }
              width={80}
              height={32}
            />
            <p className="w-16 shrink-0 text-right font-mono text-sm font-semibold tabular-nums">
              {formatLoad(lastExercise.lastLoad, unit)}
            </p>
          </div>
        </StatCard>
      )}

      <SyncStatus className="justify-center pt-1" />
    </div>
  );
}
