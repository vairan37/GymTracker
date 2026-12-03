"use client";

import clsx from "clsx";
import { parisDateFormat } from "@/lib/dates";
import { heatLevel, type HeatLevel } from "@/lib/stats";
import { StatsLink } from "@/components/stats/StatsLink";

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

export type HeatmapRow = { key: string; label: string; sets: number[]; href?: string };

/**
 * Sets per row and per week, shaded on the simulation's 10/20 thresholds.
 * A row with `href` links to its sheet from its label.
 */
export function SetsHeatmap({
  weeks,
  rows,
  selectedKey,
  labelWidth = 64,
  sparseDates = false,
}: {
  weeks: { key: string; start: Date }[];
  rows: HeatmapRow[];
  selectedKey?: string;
  labelWidth?: number;
  /** Below xl, date every other week (narrow columns), ending on this week. */
  sparseDates?: boolean;
}) {
  return (
    <>
      <div
        className="mt-3.5 grid items-center gap-[5px] text-[11px] text-muted"
        style={{ gridTemplateColumns: `${labelWidth}px repeat(${weeks.length}, minmax(0, 1fr))` }}
      >
        <span />
        {weeks.map((w, i) => (
          <span
            key={w.key}
            className={clsx("text-center whitespace-nowrap", sparseDates && (weeks.length - 1 - i) % 2 === 1 && "max-xl:invisible")}
          >
            {dayMonth.format(w.start)}
          </span>
        ))}
        {rows.map((r) => (
          <div key={r.key} className="contents">
            {r.href ? (
              <StatsLink
                href={r.href}
                scroll={false}
                aria-current={r.key === selectedKey ? "page" : undefined}
                className={clsx("truncate hover:text-foreground", r.key === selectedKey && "font-semibold text-accent")}
              >
                {r.label}
              </StatsLink>
            ) : (
              <span className="truncate">{r.label}</span>
            )}
            {r.sets.map((n, i) => (
              <span
                key={weeks[i].key}
                title={`${r.label} · sem. du ${dayMonth.format(weeks[i].start)} : ${n} série${n !== 1 ? "s" : ""}`}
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
    </>
  );
}
