"use client";

import { useMemo } from "react";
import {
  BUCKET_UNIT_LABELS,
  VOLUME_STACK,
  setsByMuscle,
  setsByZoneComparison,
  volumeByStackByBucket,
} from "@/lib/stats";
import { useStatsView } from "../StatsDataProvider";
import { STATS_GRID } from "../grid";
import { StatCard } from "../StatCard";
import { EmptyState } from "../EmptyState";
import { StatsRadarChart } from "../charts/StatsRadarChart";
import { StatsAreaChart } from "../charts/StatsAreaChart";
import { RankedBars } from "../charts/RankedBars";
import { NEUTRAL_SERIES_COLOR, chartColor } from "../charts/series";
import { formatVolume, volumeAxis } from "../format";

export function MusclesOverview() {
  const { rows, allRows, range, previous, buckets, bucketUnit, dataset } = useStatsView();
  const bw = dataset.user.bodyWeightKg;
  const unit = dataset.user.units;

  const { zones, ranking, stacked } = useMemo(
    () => ({
      zones: setsByZoneComparison(allRows, range, previous),
      ranking: setsByMuscle(rows).sort((a, b) => b.sets - a.sets),
      stacked: volumeByStackByBucket(rows, buckets, bw),
    }),
    [allRows, rows, range, previous, buckets, bw]
  );

  if (dataset.sets.length === 0) return <EmptyState />;
  if (rows.length === 0) {
    return <EmptyState message="Aucune série sur cette période" detail="Choisis une période plus longue pour voir tes muscles." />;
  }

  const compare = previous != null;
  const totalSets = ranking.reduce((s, m) => s + m.sets, 0);
  const top = ranking[0];
  const maxVolume = Math.max(0, ...stacked.map((b) => VOLUME_STACK.reduce((s, z) => s + b[z.key], 0)));
  const axis = volumeAxis(maxVolume, unit);
  const zoneSummary = zones
    .map((z) => `${z.label} ${z.current}` + (z.previous != null ? ` (avant ${z.previous})` : ""))
    .join(", ");

  return (
    <div className={STATS_GRID}>
      <StatCard title="Répartition">
        <StatsRadarChart
          title={compare ? "Séries par zone, comparées à la période précédente" : "Séries par zone"}
          summary={`Séries par zone : ${zoneSummary}.`}
          data={zones}
          angleKey="label"
          series={
            compare
              ? [
                  { key: "current", label: "Cette période", color: chartColor(1) },
                  { key: "previous", label: "Période précédente", color: NEUTRAL_SERIES_COLOR },
                ]
              : [{ key: "current", label: "Séries", color: chartColor(1) }]
          }
          isEmpty={zones.every((z) => z.current === 0 && !z.previous)}
          emptyMessage="Aucune série sur cette période"
        />
        {compare && zones.every((z) => !z.previous) && (
          <p className="mt-1 text-center text-[11px] text-muted">Aucune série sur la période précédente.</p>
        )}
      </StatCard>

      <StatCard title="Classement">
        <RankedBars
          title="Séries par muscle"
          summary={`${totalSets} séries sur la période, ${top.label} en tête avec ${top.sets}.`}
          items={ranking.map((m) => ({
            key: m.slug,
            label: m.label,
            value: m.sets,
            valueLabel: `${m.sets} sér.`,
            spokenValue: `${m.sets} série${m.sets > 1 ? "s" : ""}`,
            href: `/stats/muscles/${m.slug}`,
          }))}
        />
      </StatCard>

      <StatCard title="Volume">
        <StatsAreaChart
          title={`Volume par zone ${BUCKET_UNIT_LABELS[bucketUnit]} (${axis.unit})`}
          summary={`Volume par zone ${BUCKET_UNIT_LABELS[bucketUnit]} : ${VOLUME_STACK.map(
            (z) => `${z.label} ${formatVolume(stacked.reduce((s, b) => s + b[z.key], 0), unit)}`
          ).join(", ")}.`}
          data={stacked}
          xKey="label"
          stacked
          series={VOLUME_STACK.map((z, i) => ({
            key: z.key,
            label: z.label,
            color: z.key === "autres" ? NEUTRAL_SERIES_COLOR : chartColor(i + 1),
          }))}
          format={(v) => formatVolume(v, unit)}
          axisFormat={axis.format}
          height={220}
        />
        <p className="mt-2 text-[11px] text-muted">Autres : abdos et cardio, surtout sans charge.</p>
      </StatCard>
    </div>
  );
}
