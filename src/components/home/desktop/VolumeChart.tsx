"use client";

import { useMemo } from "react";
import { DeskCard } from "@/components/desktop/DeskCard";
import { useStatsView } from "@/components/stats/StatsDataProvider";
import { StatsLineChart } from "@/components/stats/charts/StatsLineChart";
import { NEUTRAL_SERIES_COLOR, type Series } from "@/components/stats/charts/series";
import { formatVolume, volumeAxis } from "@/components/stats/format";
import { BUCKET_UNIT_LABELS, PERIODS, volumeVsPrevious, type VolumePoint } from "@/lib/stats";
import { formatTrend, trendPercent } from "@/lib/trend";

/** Volume per bucket of the period, the period before dashed behind it. */
export function VolumeChart() {
  const { allRows, range, buckets, bucketUnit, previous, firstDay, period, dataset } = useStatsView();
  const bw = dataset.user.bodyWeightKg;
  const unit = dataset.user.units;

  const points = useMemo(
    () => volumeVsPrevious(allRows, range, buckets, bucketUnit, previous, firstDay, bw),
    [allRows, range, buckets, bucketUnit, previous, firstDay, bw]
  );
  const hasPrevious = points.some((p) => p.previous != null);
  const series: Series[] = [
    { key: "current", label: "Volume" },
    ...(hasPrevious ? [{ key: "previous", label: "période d'avant", color: NEUTRAL_SERIES_COLOR, dashed: true }] : []),
  ];
  const axis = volumeAxis(Math.max(0, ...points.flatMap((p) => [p.current, p.previous ?? 0])), unit);
  const periodLabel = PERIODS.find((p) => p.key === period)!.label;

  return (
    <DeskCard
      title={`Volume ${BUCKET_UNIT_LABELS[bucketUnit]}`}
      aside={period === "tout" ? "depuis le début" : `${periodLabel} · ${axis.unit}`}
      className="h-full"
    >
      <div className="mt-2">
        <StatsLineChart
          title={`Volume ${BUCKET_UNIT_LABELS[bucketUnit]}`}
          hideTitle
          summary={`Volume ${BUCKET_UNIT_LABELS[bucketUnit]} sur la période`}
          data={points}
          xKey="label"
          series={series}
          height={220}
          axisFormat={axis.format}
          format={(v) => formatVolume(v, unit)}
          tooltip={(d) => <PointTooltip point={d as unknown as VolumePoint} unit={unit} />}
          emptyMessage="Pas encore de volume sur cette période"
        />
      </div>
    </DeskCard>
  );
}

function PointTooltip({ point, unit }: { point: VolumePoint; unit: string }) {
  const pct = point.previous == null ? null : trendPercent(point.current, point.previous);
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-muted">{point.label}</span>
      <span className="font-semibold">{formatVolume(point.current, unit)}</span>
      {pct != null && <span className="text-muted">{formatTrend(pct).text} vs période d&apos;avant</span>}
    </div>
  );
}
