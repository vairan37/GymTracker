"use client";

import { useMemo } from "react";
import {
  bucketUnitFor,
  firstDayOf,
  sessionSummaries,
  timeBuckets,
  totalVolume,
  volumeByBucket,
} from "@/lib/stats";
import { useStatsView } from "./StatsDataProvider";
import { StatCard } from "./StatCard";
import { SyncStatus } from "./SyncStatus";
import { StatsAreaChart } from "./charts/StatsAreaChart";
import { formatVolume, volumeAxis } from "./format";

/**
 * Temporary overview to try the data layer, the period and the chart
 * wrappers; the real dashboard replaces it at step 6.
 */
export function StatsOverviewPreview() {
  const { rows, allRows, range, dataset } = useStatsView();
  const bw = dataset.user.bodyWeightKg;
  const { sessions, volume, weekly } = useMemo(() => {
    const first = firstDayOf(allRows);
    const buckets = timeBuckets(range, bucketUnitFor(range, first), first);
    return {
      sessions: sessionSummaries(rows, bw).length,
      volume: totalVolume(rows, bw),
      weekly: volumeByBucket(rows, buckets, bw),
    };
  }, [rows, allRows, range, bw]);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <StatCard title="Séances">
          <p className="font-heading text-2xl font-extrabold">{sessions}</p>
        </StatCard>
        <StatCard title="Volume">
          <p className="font-heading text-2xl font-extrabold">{formatVolume(volume, dataset.user.units)}</p>
        </StatCard>
      </div>
      <StatCard title="Volume">
        <StatsAreaChart
          title={`Volume par période (${volumeAxis(Math.max(0, ...weekly.map((w) => w.value)), dataset.user.units).unit})`}
          axisFormat={volumeAxis(Math.max(0, ...weekly.map((w) => w.value)), dataset.user.units).format}
          summary={`Volume total de ${formatVolume(volume, dataset.user.units)} sur ${weekly.length} intervalles.`}
          data={weekly}
          xKey="label"
          series={[{ key: "value", label: "Volume" }]}
          format={(v) => formatVolume(v, dataset.user.units)}
        />
      </StatCard>
      <SyncStatus />
    </div>
  );
}
