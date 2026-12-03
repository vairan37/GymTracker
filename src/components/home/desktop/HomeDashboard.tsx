"use client";

import { Suspense } from "react";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { StatsDataProvider } from "@/components/stats/StatsDataProvider";
import { StatsGate, StatsSkeleton } from "@/components/stats/StatsGate";
import { HomeKpis } from "./HomeKpis";
import { MuscleHeatmap } from "./MuscleHeatmap";
import { VolumeChart } from "./VolumeChart";
import { RecentSessions } from "./RecentSessions";

/**
 * The desktop home below the top bar. Mounted only on wide windows, so
 * phones never load the stats snapshot from the home page. `templates`
 * comes from the server and shows even while the stats load.
 */
export function HomeDashboard({ userId, templates }: { userId: string; templates: React.ReactNode }) {
  const isDesktop = useIsDesktop();
  if (!isDesktop) return null;

  return (
    // usePeriod reads the URL's search params, which needs a Suspense boundary.
    <Suspense fallback={<StatsSkeleton />}>
      <StatsDataProvider userId={userId}>
        <div className="flex flex-col gap-4">
          <StatsGate>
            <HomeKpis />
            <div className="grid grid-cols-12 gap-4">
              <div className="col-span-5">
                <MuscleHeatmap />
              </div>
              <div className="col-span-7">
                <VolumeChart />
              </div>
            </div>
          </StatsGate>
          <div className="grid grid-cols-12 items-stretch gap-4">
            <div className="col-span-5">{templates}</div>
            <div className="col-span-7">
              <StatsGate>
                <RecentSessions />
              </StatsGate>
            </div>
          </div>
        </div>
      </StatsDataProvider>
    </Suspense>
  );
}
