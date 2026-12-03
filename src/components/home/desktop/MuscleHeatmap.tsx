"use client";

import { useMemo } from "react";
import { DeskCard } from "@/components/desktop/DeskCard";
import { SetsHeatmap } from "@/components/desktop/SetsHeatmap";
import { useStatsView } from "@/components/stats/StatsDataProvider";
import { weeklySetsByZone } from "@/lib/stats";

const WEEKS = 8;

/** Sets per muscle zone for each of the last 8 weeks, shaded on the simulation's 10/20 thresholds. */
export function MuscleHeatmap() {
  const { allRows, today } = useStatsView();
  const { weeks, zones } = useMemo(() => weeklySetsByZone(allRows, today, WEEKS), [allRows, today]);

  return (
    <DeskCard title="Séries par muscle" aside={`${WEEKS} dernières semaines`} className="h-full">
      <SetsHeatmap weeks={weeks} rows={zones} sparseDates />
    </DeskCard>
  );
}
