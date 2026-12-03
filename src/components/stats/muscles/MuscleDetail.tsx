"use client";

import { useMemo } from "react";
import { ArrowLeft } from "lucide-react";
import {
  BUCKET_UNIT_LABELS,
  countSets,
  exerciseContribution,
  filterRows,
  isBodyweightRow,
  latestSession,
  muscleLabel,
  sessionSummaries,
  sessionsByBucket,
  sessionsPerWeek,
  volumeByBucket,
  type MuscleSlug,
} from "@/lib/stats";
import { useStatsView } from "../StatsDataProvider";
import { StatsLink } from "../StatsLink";
import { StatCard } from "../StatCard";
import { KeyFigure } from "../KeyFigure";
import { EmptyState } from "../EmptyState";
import { StatsAreaChart } from "../charts/StatsAreaChart";
import { StatsBarChart } from "../charts/StatsBarChart";
import { RankedBars } from "../charts/RankedBars";
import { describeSets, formatNumber, formatShortDate, formatVolume, volumeAxis } from "../format";

const PERIOD_EMPTY = "Aucune série sur ce muscle pendant cette période";

/** `embedded`: shown under the desktop heatmap, which replaces the back link. */
export function MuscleDetail({ muscle, embedded = false }: { muscle: MuscleSlug; embedded?: boolean }) {
  const { allRows, range, buckets, bucketUnit, firstDay, dataset } = useStatsView();
  const bw = dataset.user.bodyWeightKg;
  const unit = dataset.user.units;
  const label = muscleLabel(muscle);

  const stats = useMemo(() => {
    const muscleRows = allRows.filter((r) => r.muscle === muscle);
    const rows = filterRows(muscleRows, range);
    return {
      muscleRows,
      rows,
      sets: countSets(rows),
      perWeek: sessionsPerWeek(rows, range, firstDay),
      volume: volumeByBucket(rows, buckets, bw),
      sessions: sessionsByBucket(sessionSummaries(rows, bw), buckets),
      contribution: exerciseContribution(rows, bw),
      // The last session is all time: it says when the muscle was last worked.
      last: latestSession(muscleRows),
    };
  }, [allRows, muscle, range, firstDay, buckets, bw]);

  const back = (
    <StatsLink href="/stats/muscles" className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted">
      <ArrowLeft aria-hidden className="h-4 w-4" /> Muscles
    </StatsLink>
  );
  const heading = <h2 className="text-xl font-heading font-bold">{label}</h2>;

  if (stats.muscleRows.length === 0) {
    return (
      <div className="space-y-4">
        {!embedded && back}
        {heading}
        <EmptyState message="Pas encore de séries pour ce muscle" detail="Ajoute un exo qui le travaille à ta prochaine séance." />
      </div>
    );
  }

  const { last } = stats;
  const unitLabel = BUCKET_UNIT_LABELS[bucketUnit];
  const totalVolume = stats.volume.reduce((s, b) => s + b.value, 0);
  const axis = volumeAxis(Math.max(0, ...stats.volume.map((b) => b.value)), unit);
  const totalSessions = stats.sessions.reduce((s, b) => s + b.value, 0);

  return (
    <div className="space-y-3">
      {!embedded && back}
      {heading}

      <div className="grid grid-cols-3 gap-2">
        <KeyFigure label="Séries" value={String(stats.sets)} detail="sur la période" />
        <KeyFigure label="Fréquence" value={`${formatNumber(Math.round(stats.perWeek * 10) / 10)}×`} detail="séance par semaine" />
        <KeyFigure label="Dernière séance" value={last ? formatShortDate(last.day) : "–"} detail="tous temps" />
      </div>

      <StatCard title="Volume">
        <StatsAreaChart
          title={`Volume ${unitLabel} (${axis.unit})`}
          summary={`Volume ${label.toLowerCase()} de ${formatVolume(totalVolume, unit)} sur la période, ${unitLabel}.`}
          data={stats.volume}
          xKey="label"
          series={[{ key: "value", label: "Volume" }]}
          format={(v) => formatVolume(v, unit)}
          axisFormat={axis.format}
          emptyMessage={PERIOD_EMPTY}
        />
      </StatCard>

      <StatCard title="Exercices">
        <RankedBars
          title="Part des séries par exercice"
          summary={
            stats.contribution.length === 0
              ? "Aucune série sur la période."
              : stats.contribution.map((c) => `${c.name} ${Math.round(c.share * 100)} %`).join(", ") + "."
          }
          items={stats.contribution.map((c) => ({
            key: c.exerciseId,
            label: c.name,
            value: c.share,
            valueLabel: `${Math.round(c.share * 100)} %`,
            href: `/stats/exercices/${encodeURIComponent(c.exerciseId)}`,
          }))}
          isEmpty={stats.contribution.length === 0}
          emptyMessage={PERIOD_EMPTY}
        />
      </StatCard>

      <StatCard title="Séances">
        <StatsBarChart
          title={`Séances ${unitLabel}`}
          summary={`${totalSessions} séance${totalSessions > 1 ? "s" : ""} avec ce muscle sur la période.`}
          data={stats.sessions}
          xKey="label"
          series={[{ key: "value", label: "Séances" }]}
          format={(v) => `${v} séance${v > 1 ? "s" : ""}`}
          integer
          emptyMessage={PERIOD_EMPTY}
        />
      </StatCard>

      {last && (
        <StatCard title="Dernière séance">
          <p className="text-sm text-muted">
            {last.name} · {formatShortDate(last.day)}
          </p>
          <ul className="mt-2 divide-y divide-border">
            {last.exercises.map((ex) => (
              <li key={ex.exerciseId} className="py-2">
                <StatsLink href={`/stats/exercices/${encodeURIComponent(ex.exerciseId)}`} className="block">
                  <p className="font-semibold capitalize">{ex.name}</p>
                  <p className="font-mono text-xs tabular-nums text-muted">
                    {describeSets(
                      ex.sets.map((s) => ({ steps: s.steps })),
                      unit,
                      isBodyweightRow(ex.sets[0].main)
                    )}
                  </p>
                </StatsLink>
              </li>
            ))}
          </ul>
        </StatCard>
      )}
    </div>
  );
}
