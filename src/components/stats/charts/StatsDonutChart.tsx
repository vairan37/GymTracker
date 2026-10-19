"use client";

import { Cell, Label, Pie, PieChart } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatNumber } from "../format";
import { ChartFrame } from "./ChartFrame";
import { NEUTRAL_SERIES_COLOR, chartColor, tooltipRow } from "./series";

export type DonutSlice = {
  key: string;
  label: string;
  value: number;
  /** A fixed color for this category (theme variable), so it keeps it whatever the period. */
  color?: string;
};

/**
 * Colored slices beyond this fold into "Autres" — one per --chart-N slot,
 * hues are never generated past the palette.
 */
const MAX_SLICES = 5;

/**
 * Non-empty slices, largest first — or in the given order with
 * `keepOrder` (fixed categories, so neighbors and colors don't move between
 * periods); the overflow joins "Autres" (the existing one, if any), last.
 */
export function foldSlices(slices: readonly DonutSlice[], keepOrder = false): DonutSlice[] {
  const nonEmpty = slices.filter((s) => s.value > 0);
  const others = nonEmpty.find((s) => s.key === "autres");
  const rest0 = nonEmpty.filter((s) => s.key !== "autres");
  const sorted = keepOrder ? rest0 : rest0.sort((a, b) => b.value - a.value);
  const kept = sorted.slice(0, MAX_SLICES);
  const rest = sorted.slice(MAX_SLICES).reduce((sum, s) => sum + s.value, 0) + (others?.value ?? 0);
  return rest > 0 ? [...kept, { ...(others ?? { key: "autres", label: "Autres" }), value: rest }] : kept;
}

/** Share of a whole, with a direct-labeled list under it (values never read by color alone). */
export function StatsDonutChart({
  title,
  summary,
  slices,
  centerLabel,
  keepOrder = false,
  format = formatNumber,
  emptyMessage,
}: {
  title: string;
  summary: string;
  slices: DonutSlice[];
  /** Under the total, in the hole. */
  centerLabel?: string;
  /** Fixed categories: draw them in the given order instead of by size. */
  keepOrder?: boolean;
  format?: (value: number) => string;
  emptyMessage?: string;
}) {
  const folded = foldSlices(slices, keepOrder);
  const total = folded.reduce((s, x) => s + x.value, 0);
  // Without a fixed color, slots follow the slice's rank, "Autres" neutral.
  const color = (s: DonutSlice, i: number) => s.color ?? (s.key === "autres" ? NEUTRAL_SERIES_COLOR : chartColor(i + 1));
  const config: ChartConfig = Object.fromEntries(folded.map((s, i) => [s.key, { label: s.label, color: color(s, i) }]));

  return (
    <ChartFrame title={title} summary={summary} isEmpty={total === 0} emptyMessage={emptyMessage}>
      <ChartContainer config={config} className="mx-auto aspect-square" style={{ height: 180 }}>
        <PieChart>
          <ChartTooltip cursor={false} content={<ChartTooltipContent nameKey="key" hideLabel formatter={tooltipRow(config, format)} />} />
          <Pie data={folded} dataKey="value" nameKey="key" isAnimationActive={false} innerRadius="62%" outerRadius="100%" paddingAngle={2} strokeWidth={0}>
            {folded.map((s) => (
              <Cell key={s.key} fill={`var(--color-${s.key})`} />
            ))}
            <Label
              content={({ viewBox }) => {
                if (!viewBox || !("cx" in viewBox) || viewBox.cx == null || viewBox.cy == null) return null;
                return (
                  <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                    <tspan x={viewBox.cx} y={viewBox.cy} className="fill-foreground font-heading text-2xl font-extrabold">
                      {format(total)}
                    </tspan>
                    {centerLabel && (
                      <tspan x={viewBox.cx} y={viewBox.cy + 20} className="fill-muted-foreground text-xs">
                        {centerLabel}
                      </tspan>
                    )}
                  </text>
                );
              }}
            />
          </Pie>
        </PieChart>
      </ChartContainer>
      <ul className="mt-3 space-y-1 text-sm">
        {folded.map((s, i) => (
          <li key={s.key} className="flex items-center gap-2">
            <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ background: color(s, i) }} />
            <span className="truncate">{s.label}</span>
            <span className="ml-auto font-mono tabular-nums text-muted">
              {format(s.value)} · {Math.round((s.value / total) * 100)} %
            </span>
          </li>
        ))}
      </ul>
    </ChartFrame>
  );
}
