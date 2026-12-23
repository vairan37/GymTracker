"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useMemo } from "react";
import { DeskCard } from "@/components/desktop/DeskCard";
import { useStatsView } from "@/components/stats/StatsDataProvider";
import { formatDayDate, formatVolume } from "@/components/stats/format";
import { muscleLabel, sessionSummaries, withCardioSessions } from "@/lib/stats";
import { formatMinutesTotal } from "@/lib/trackMode";

const ROWS = 5;

/** The last 5 sessions, all time, as a table. */
export function RecentSessions() {
  const { allRows, allCardioRows, dataset } = useStatsView();
  const unit = dataset.user.units;
  const sessions = useMemo(
    () => withCardioSessions(sessionSummaries(allRows, dataset.user.bodyWeightKg), allCardioRows).slice(0, ROWS),
    [allRows, allCardioRows, dataset.user.bodyWeightKg]
  );

  return (
    <DeskCard
      title="Dernières séances"
      aside={
        <Link href="/stats/seances" className="inline-flex items-center gap-1 font-semibold text-accent">
          Voir tout <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      }
      className="h-full"
    >
      {sessions.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">Pas encore de séance</p>
      ) : (
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] text-muted">
              <th className="py-2 font-medium">Date</th>
              <th className="py-2 font-medium">Séance</th>
              <th className="py-2 font-medium">Muscles</th>
              <th className="py-2 text-right font-medium">Séries</th>
              <th className="py-2 text-right font-medium">Volume</th>
            </tr>
          </thead>
          <tbody>
            {sessions.map((s) => (
              <tr key={s.workoutId} className="border-t border-border">
                <td className="py-2.5 whitespace-nowrap text-muted">{formatDayDate(s.day)}</td>
                <td className="max-w-0 truncate py-2.5 font-semibold">{s.name}</td>
                <td className="py-2.5">
                  <span className="flex gap-1">
                    {s.muscles.slice(0, 2).map((m) => (
                      <span key={m} className="whitespace-nowrap rounded-pill bg-surface px-2 py-0.5 text-[11px]">
                        {muscleLabel(m)}
                      </span>
                    ))}
                  </span>
                </td>
                <td className="py-2.5 text-right tabular-nums">{s.sets}</td>
                <td className="py-2.5 text-right whitespace-nowrap tabular-nums">
                  {s.volume > 0 || s.cardioSec === 0 ? formatVolume(s.volume, unit) : formatMinutesTotal(s.cardioSec)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </DeskCard>
  );
}
