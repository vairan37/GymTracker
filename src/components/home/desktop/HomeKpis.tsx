"use client";

import { useMemo } from "react";
import { KpiCard } from "@/components/desktop/KpiCard";
import { useStatsView } from "@/components/stats/StatsDataProvider";
import { formatLoad, formatShortDate, formatVolume } from "@/components/stats/format";
import {
  computeStreakWeeks,
  latestPrInRange,
  periodRange,
  periodTotals,
  sessionSummaries,
  withCardioSessions,
  type PeriodKey,
} from "@/lib/stats";
import { SIDE_LABELS } from "@/lib/sets";
import { trendPercent } from "@/lib/trend";

const PERIOD_TEXT: Record<PeriodKey, string> = { "7j": "7 jours", "30j": "30 jours", "3m": "3 mois", tout: "tout" };

/** The home's 4 key figures: sessions and volume of the period (with trend), streak, all-time last PR. */
export function HomeKpis() {
  const { allRows, allCardioRows, range, previous, period, today, dataset } = useStatsView();
  const bw = dataset.user.bodyWeightKg;
  const unit = dataset.user.units;

  const { totals, streak, pr } = useMemo(() => {
    const sessionDays = Object.values(dataset.sessions).map((s) => new Date(s.day));
    return {
      totals: periodTotals(allRows, sessionDays, range, previous, bw),
      // Only sessions with a logged set, like the stats: an empty started one would stretch the streak.
      streak: computeStreakWeeks(
        withCardioSessions(sessionSummaries(allRows, bw), allCardioRows).map((s) => s.day),
        dataset.user.weeklyGoal,
        today
      ),
      pr: latestPrInRange(allRows, periodRange("tout", today), bw),
    };
  }, [allRows, allCardioRows, dataset, range, previous, bw, today]);

  const over = previous ? `sur ${PERIOD_TEXT[period]}` : "au total";
  return (
    <div className="grid grid-cols-4 gap-4">
      <KpiCard
        label="Séances"
        value={String(totals.sessions)}
        detail={totals.prevSessions == null ? over : `${over} · ${totals.prevSessions} la période d'avant`}
        trend={totals.prevSessions == null ? null : trendPercent(totals.sessions, totals.prevSessions)}
      />
      <KpiCard
        label="Volume"
        value={formatVolume(totals.volume, unit)}
        detail={over}
        trend={totals.prevVolume == null ? null : trendPercent(totals.volume, totals.prevVolume)}
      />
      <KpiCard
        label="Série"
        value={`${streak} sem.`}
        detail={`objectif atteint ${streak} semaine${streak !== 1 ? "s" : ""} d'affilée`}
      />
      <KpiCard
        label="Dernier PR"
        value={pr ? `${pr.side !== "both" ? `${SIDE_LABELS[pr.side]} ` : ""}${formatLoad(pr.weight, unit)}` : "—"}
        detail={pr ? `${pr.name} · ${formatShortDate(pr.day)}` : "pas encore de record"}
      />
    </div>
  );
}
