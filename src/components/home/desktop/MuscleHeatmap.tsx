"use client";

import { useMemo } from "react";
import clsx from "clsx";
import { DeskCard } from "@/components/desktop/DeskCard";
import { useStatsView } from "@/components/stats/StatsDataProvider";
import { parisDateFormat } from "@/lib/dates";
import { heatLevel, weeklySetsByZone, type HeatLevel } from "@/lib/stats";

const WEEKS = 8;
const dayMonth = parisDateFormat({ day: "numeric", month: "numeric" });

const SHADE: Record<HeatLevel, string> = {
  none: "bg-surface",
  low: "bg-accent/35",
  ok: "bg-accent/70",
  high: "bg-accent",
};

const LEGEND: { level: HeatLevel; label: string }[] = [
  { level: "none", label: "0" },
  { level: "low", label: "< 10" },
  { level: "ok", label: "10–20" },
  { level: "high", label: "> 20" },
];

/** Sets per muscle zone for each of the last 8 weeks, shaded on the simulation's 10/20 thresholds. */
export function MuscleHeatmap() {
  const { allRows, today } = useStatsView();
  const { weeks, zones } = useMemo(() => weeklySetsByZone(allRows, today, WEEKS), [allRows, today]);

  return (
    <DeskCard title="Séries par muscle" aside={`${WEEKS} dernières semaines`} className="h-full">
      <div className="mt-3.5 grid grid-cols-[64px_repeat(8,minmax(0,1fr))] items-center gap-[5px] text-[11px] text-muted">
        <span />
        {weeks.map((w, i) => (
          // Below xl the columns are too narrow for 8 dates: every other one, ending on this week.
          <span key={w.key} className={clsx("text-center whitespace-nowrap", (WEEKS - 1 - i) % 2 === 1 && "max-xl:invisible")}>
            {dayMonth.format(w.start)}
          </span>
        ))}
        {zones.map((z) => (
          <div key={z.key} className="contents">
            <span className="truncate">{z.label}</span>
            {z.sets.map((n, i) => (
              <span
                key={weeks[i].key}
                title={`${z.label} · sem. du ${dayMonth.format(weeks[i].start)} : ${n} série${n !== 1 ? "s" : ""}`}
                className={clsx("h-6 rounded-md", SHADE[heatLevel(n)])}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="mt-3.5 flex items-center justify-end gap-3 text-[11px] text-muted">
        {LEGEND.map((l) => (
          <span key={l.level} className="flex items-center gap-1.5">
            <span className={clsx("h-3 w-3 rounded-[4px]", SHADE[l.level])} />
            {l.label}
          </span>
        ))}
      </div>
    </DeskCard>
  );
}
