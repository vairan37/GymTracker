import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/session";
import { StatsDataProvider } from "@/components/stats/StatsDataProvider";
import { StatsTabs } from "@/components/stats/StatsTabs";
import { PeriodSelector } from "@/components/stats/PeriodSelector";
import { StatsGate, StatsSkeleton } from "@/components/stats/StatsGate";

// The pages under /stats are client shells: the numbers are computed on the
// device from the IndexedDB snapshot, so the HTML holds no user data and a
// cached copy works offline (see src/sw.ts). Only the user id comes from
// the server, to pick the right snapshot.
export default async function StatsLayout({ children }: LayoutProps<"/stats">) {
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  return (
    <div className="mx-auto max-w-lg px-4 pb-8 lg:max-w-6xl">
      <h1 className="pt-4 text-xl font-heading font-bold">Stats</h1>
      <StatsDataProvider userId={userId}>
        {/* The tabs, the period and the pages read ?periode= on the client. */}
        <Suspense fallback={<div className="mt-4 h-[86px]" />}>
          <div className="mt-4 space-y-3 lg:flex lg:items-center lg:justify-between lg:gap-4 lg:space-y-0">
            <StatsTabs />
            <PeriodSelector />
          </div>
        </Suspense>
        <Suspense fallback={<StatsSkeleton />}>
          <StatsGate>
            <div className="mt-4">{children}</div>
          </StatsGate>
        </Suspense>
      </StatsDataProvider>
    </div>
  );
}
