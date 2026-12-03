"use client";

import type { ChartConfig } from "@/components/ui/chart";

/** One plotted measure. Colors come from the theme's --chart-N slots, in order. */
export type Series = {
  key: string;
  label: string;
  /** Defaults to the next --chart-N slot. Never a hard-coded color. */
  color?: string;
  /** Drawn dashed (a comparison line, e.g. the previous period). */
  dashed?: boolean;
};

/** Slot N of the categorical palette (1-based, 5 slots; the theme picks them per accent). */
export function chartColor(slot: number): string {
  return `var(--chart-${((slot - 1) % 5) + 1})`;
}

/**
 * Recharts throttles touchmove to the next animation frame by default: the
 * hover point then trails the finger by one step. Touch moves are handled
 * right away; mouse, pointer, scroll and wheel stay throttled.
 */
export const TOUCH_FOLLOWS_FINGER = ["mousemove", "pointermove", "scroll", "wheel"] as const;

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

/**
 * Round y-axis ticks around the data (65 → 67.5 kg gives 65, 66, 67, 68),
 * so the axis never reads "66,3".
 */
export function niceTicks(values: readonly number[], count = 4): number[] {
  if (values.length === 0) return [0, 1];
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.abs(max) || 1;
  const raw = span / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? 10 * magnitude;
  let lo = Math.floor(min / step) * step;
  let hi = Math.ceil(max / step) * step;
  if (lo === hi) [lo, hi] = [Math.max(0, lo - step), hi + step];
  const ticks: number[] = [];
  for (let t = Math.max(0, lo); t <= hi + step / 1000; t += step) ticks.push(Math.round(t * 1000) / 1000);
  return ticks;
}
