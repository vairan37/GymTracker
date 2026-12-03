"use client";

import { Suspense } from "react";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { StatsDataProvider } from "@/components/stats/StatsDataProvider";
import { StatsGate, StatsSkeleton } from "@/components/stats/StatsGate";
import { StatsDashboard } from "@/components/stats/dashboard/StatsDashboard";

/**
 * The stats overview on the desktop home page. Mounted only on wide windows,
 * so phones never load the stats snapshot from the home page.
 */
export function DesktopStats({ userId }: { userId: string }) {
  const isDesktop = useIsDesktop();
  if (!isDesktop) return null;

  return (
    // usePeriod reads the URL's search params, which needs a Suspense boundary.
    <Suspense fallback={<StatsSkeleton />}>
      <StatsDataProvider userId={userId}>
        <StatsGate>
          <StatsDashboard />
        </StatsGate>
      </StatsDataProvider>
    </Suspense>
  );
}
