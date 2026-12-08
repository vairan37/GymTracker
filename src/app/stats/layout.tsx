import { Suspense } from "react";
import { StatsDataProvider } from "@/components/stats/StatsDataProvider";
import { StatsTabs } from "@/components/stats/StatsTabs";
import { PeriodSelector } from "@/components/stats/PeriodSelector";
import { StatsGate, StatsSkeleton } from "@/components/stats/StatsGate";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { ExerciseTableStateProvider } from "@/components/stats/desktop/ExerciseTableState";

// The pages under /stats are client shells: the numbers are computed on the
// device from IndexedDB (src/lib/offline), so the HTML holds no workout data (only the theme) and
// a cached copy works offline (see src/sw.ts).
export default function StatsLayout({ children }: LayoutProps<"/stats">) {
  return (
    <div className="mx-auto max-w-lg px-4 pb-8 lg:max-w-none lg:px-0 lg:pb-0">
      <h1 className="pt-4 text-xl font-heading font-bold lg:hidden">Stats</h1>
      <div className="hidden lg:block">
        <DesktopTopBar
          title="Stats"
          actions={
            <Suspense fallback={null}>
              <StatsTabs variant="desktop" />
              <PeriodSelector />
            </Suspense>
          }
        />
      </div>
      <StatsDataProvider>
        {/* The tabs, the period and the pages read ?periode= on the client. */}
        <Suspense fallback={<div className="mt-4 h-[86px] lg:hidden" />}>
          <div className="mt-4 space-y-3 lg:hidden">
            <StatsTabs />
            <PeriodSelector />
          </div>
        </Suspense>
        <Suspense fallback={<StatsSkeleton />}>
          <StatsGate>
            <div className="mt-4">
              <ExerciseTableStateProvider>{children}</ExerciseTableStateProvider>
            </div>
          </StatsGate>
        </Suspense>
      </StatsDataProvider>
    </div>
  );
}
