"use client";

import { useMemo } from "react";
import { cardioSessions, inRange, type CardioRow, type DateRange, type StatsExercise } from "@/lib/stats";
import { formatDistance, formatDuration, formatMinutesTotal } from "@/lib/trackMode";
import { StatCard } from "../StatCard";
import { KeyFigure } from "../KeyFigure";
import { StatsLineChart } from "../charts/StatsLineChart";
import { formatNumber, formatShortDate } from "../format";

const PERIOD_EMPTY = "Pas de séance de cet exo sur cette période";

/** The page of an exercise logged as a duration or a distance: both per session, the time only when there is one. */
export function CardioExerciseDetail({
  exercise,
  rows,
  range,
}: {
  exercise: StatsExercise;
  /** Its duration and distance sets, all time. */
  rows: readonly CardioRow[];
  range: DateRange;
}) {
  const { sessions, best, longest, farthest } = useMemo(() => {
    const all = cardioSessions(rows);
    const longestSet = rows.reduce<CardioRow | null>((b, r) => (b == null || r.durationSec > b.durationSec ? r : b), null);
    const farthestSet = rows.reduce<CardioRow | null>(
      (b, r) => (r.distanceKm != null && r.distanceKm > (b?.distanceKm ?? 0) ? r : b),
      null
    );
    const bestDistance = all.reduce<number | null>((b, s) => (s.distanceKm == null ? b : Math.max(b ?? 0, s.distanceKm)), null);
    return { sessions: all.filter((s) => inRange(s.day, range)), best: bestDistance, longest: longestSet, farthest: farthestSet };
  }, [rows, range]);

  const total = sessions.reduce((sum, s) => sum + s.durationSec, 0);
  // Never timed: a page of distances only.
  const timed = rows.some((r) => r.durationSec > 0) || !farthest;
  const totalKm = sessions.reduce((sum, s) => sum + (s.distanceKm ?? 0), 0);
  const hasDistance = sessions.some((s) => s.distanceKm != null);
  const data = sessions.map((s) => ({
    label: formatShortDate(s.day),
    minutes: Math.round((s.durationSec / 60) * 10) / 10,
    distance: s.distanceKm,
  }));

  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-xl font-heading font-bold capitalize">{exercise.name}</h2>
        <p className="text-sm capitalize text-muted">{timed ? "Durée" : "Distance"} · {exercise.equipment}</p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {timed ? (
          <>
            <KeyFigure
              label="Plus longue série"
              value={longest ? formatDuration(longest.durationSec) : "–"}
              detail={longest ? formatShortDate(longest.day) : undefined}
            />
            <KeyFigure label="Temps total" value={formatMinutesTotal(total)} detail="sur la période" />
          </>
        ) : (
          <>
            <KeyFigure
              label="Plus longue série"
              value={formatDistance(farthest?.distanceKm ?? 0)}
              detail={farthest ? formatShortDate(farthest.day) : undefined}
            />
            <KeyFigure label="Distance totale" value={formatDistance(totalKm)} detail="sur la période" />
          </>
        )}
        <KeyFigure label="Séances" value={String(sessions.length)} detail="sur la période" />
      </div>

      {timed && (
      <StatCard title="Durée">
        <StatsLineChart
          title="Durée par séance (min)"
          summary={`${formatMinutesTotal(total)} en ${sessions.length} séance${sessions.length > 1 ? "s" : ""} sur la période.`}
          data={data}
          xKey="label"
          series={[{ key: "minutes", label: "Durée" }]}
          format={(v) => formatDuration(v * 60)}
          emptyMessage={PERIOD_EMPTY}
        />
      </StatCard>
      )}

      {(hasDistance || !timed) && (
        <StatCard title="Distance">
          <StatsLineChart
            title="Distance par séance (km)"
            summary={best != null ? `Meilleure distance : ${formatDistance(best)}.` : "Distance par séance."}
            data={data}
            xKey="label"
            series={[{ key: "distance", label: "Distance" }]}
            format={(v) => formatDistance(v)}
            axisFormat={(v) => formatNumber(v)}
            emptyMessage={PERIOD_EMPTY}
          />
        </StatCard>
      )}
    </div>
  );
}
