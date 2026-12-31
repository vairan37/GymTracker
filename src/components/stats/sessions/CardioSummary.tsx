"use client";

import { ChevronRight } from "lucide-react";
import { cardioExercises, cardioTotals, type CardioRow } from "@/lib/stats";
import { formatCardioTotal, formatDistance, formatMinutesTotal } from "@/lib/trackMode";
import { StatsLink } from "../StatsLink";

/**
 * The period's duration and distance sets (cardio, planks): total time and distance,
 * then each exercise, linking to its page. Nothing when there are none.
 */
export function CardioSummary({ rows }: { rows: readonly CardioRow[] }) {
  if (rows.length === 0) return null;
  const totals = cardioTotals(rows);
  const exercises = cardioExercises(rows);
  return (
    <div>
      <div className="flex items-baseline gap-4">
        <p>
          <span className="font-mono text-2xl font-bold tabular-nums">{totals.durationSec > 0 || totals.distanceKm == null
              ? formatMinutesTotal(totals.durationSec)
              : formatDistance(totals.distanceKm)}</span>
          <span className="ml-1 text-xs text-muted">
            en {totals.sessions} séance{totals.sessions > 1 ? "s" : ""}
          </span>
        </p>
        {totals.distanceKm != null && totals.durationSec > 0 && (
          <p className="font-mono text-lg font-semibold tabular-nums">{formatDistance(totals.distanceKm)}</p>
        )}
      </div>
      <ul className="mt-2 divide-y divide-border">
        {exercises.map((e) => (
          <li key={e.exerciseId}>
            <StatsLink href={`/stats/exercices/${e.exerciseId}`} className="flex items-center gap-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate font-semibold">{e.name}</span>
              <span className="shrink-0 text-right font-mono tabular-nums">
                {formatCardioTotal(e.durationSec, e.distanceKm)}
              </span>
              <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted" />
            </StatsLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
