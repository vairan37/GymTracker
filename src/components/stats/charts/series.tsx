"use client";

import type { ChartConfig } from "@/components/ui/chart";

/** One plotted measure. Colors come from the theme's --chart-N slots, in order. */
export type Series = {
  key: string;
  label: string;
  /** Defaults to the next --chart-N slot. Never a hard-coded color. */
  color?: string;
};

/** Slot N of the categorical palette (1-based, 5 slots; the theme picks them per accent). */
export function chartColor(slot: number): string {
  return `var(--chart-${((slot - 1) % 5) + 1})`;
}

/** Folded "Autres" and previous-period marks: neutral, so they never read as a series of their own. */
export const NEUTRAL_SERIES_COLOR = "var(--muted)";

export function seriesConfig(series: readonly Series[]): ChartConfig {
  return Object.fromEntries(series.map((s, i) => [s.key, { label: s.label, color: s.color ?? chartColor(i + 1) }]));
}

/**
 * Tooltip row renderer for ChartTooltipContent's `formatter`: color mark,
 * series label in muted ink, value in text ink (never the series color).
 */
export function tooltipRow(config: ChartConfig, format: (value: number) => string) {
  return function TooltipRow(value: unknown, name: unknown) {
    const key = String(name);
    return (
      <div className="flex w-full items-center gap-2">
        <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ background: `var(--color-${key})` }} />
        <span className="text-muted-foreground">{config[key]?.label ?? key}</span>
        <span className="ml-auto font-mono font-medium tabular-nums text-foreground">
          {typeof value === "number" ? format(value) : String(value)}
        </span>
      </div>
    );
  };
}
