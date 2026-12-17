"use client";

import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { formatNumber } from "../format";
import { ChartFrame, hasNoData } from "./ChartFrame";
import { seriesConfig, tooltipRow, type Series, TOUCH_FOLLOWS_FINGER } from "./series";

/** `T` is the row type: `barColor` gets the rows as the caller built them, no cast needed. */
type Props<T extends Record<string, unknown>> = {
  title: string;
  summary: string;
  data: T[];
  xKey: string;
  series: Series[];
  /** "horizontal" bars grow left to right, one row per category (rankings). */
  orientation?: "vertical" | "horizontal";
  /** Several series side by side ("grouped") or on top of each other ("stacked"). */
  arrangement?: "grouped" | "stacked";
  /** Per-bar color for a single series (e.g. goal reached or not); must return theme variables. */
  barColor?: (datum: T) => string;
  mini?: boolean;
  height?: number;
  /** Tooltip values, with their unit. */
  format?: (value: number) => string;
  /** Axis ticks, without unit (the title carries it). */
  axisFormat?: (value: number) => string;
  /** Counts: whole-number ticks only. */
  integer?: boolean;
  /** A dashed target line (vertical bars only), e.g. the weekly goal. */
  reference?: { value: number; label: string };
  emptyMessage?: string;
  isEmpty?: boolean;
};

export function StatsBarChart<T extends Record<string, unknown>>({
  title,
  summary,
  data,
  xKey,
  series,
  orientation = "vertical",
  arrangement = "grouped",
  barColor,
  mini = false,
  height,
  format = formatNumber,
  axisFormat = formatNumber,
  integer = false,
  reference,
  emptyMessage,
  isEmpty = hasNoData(data, series.map((s) => s.key)),
}: Props<T>) {
  const config = seriesConfig(series);
  const horizontal = orientation === "horizontal";
  const stacked = arrangement === "stacked";
  // Rankings grow with their row count; columns keep a fixed height.
  const h = height ?? (mini ? 72 : horizontal ? Math.max(120, data.length * 32 + 24) : 200);
  const radius = (last: boolean): [number, number, number, number] =>
    !last ? [0, 0, 0, 0] : horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0];

  return (
    <ChartFrame title={title} summary={summary} isEmpty={isEmpty} emptyMessage={emptyMessage} mini={mini}>
      <ChartContainer config={config} className="aspect-auto w-full" style={{ height: h }}>
        <BarChart
          accessibilityLayer={!mini}
          throttledEvents={TOUCH_FOLLOWS_FINGER}
          data={data}
          layout={horizontal ? "vertical" : "horizontal"}
          barGap={2}
          margin={mini ? { top: 4, right: 0, bottom: 0, left: 0 } : { top: 8, right: 8, bottom: 0, left: 0 }}
        >
          {!mini && <CartesianGrid vertical={horizontal} horizontal={!horizontal} />}
          {horizontal ? (
            <>
              <XAxis type="number" hide />
              <YAxis
                type="category"
                dataKey={xKey}
                hide={mini}
                tickLine={false}
                axisLine={false}
                width={88}
                interval={0}
              />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} hide={mini} tickLine={false} axisLine={false} tickMargin={8} minTickGap={8} />
              <YAxis hide={mini} tickLine={false} axisLine={false} width={36} allowDecimals={!integer} domain={integer ? [0, (max: number) => Math.max(1, max, reference?.value ?? 0)] : undefined} tickFormatter={(v: number) => axisFormat(v)} />
            </>
          )}
          {reference && !horizontal && !mini && (
            <ReferenceLine
              y={reference.value}
              stroke="var(--foreground)"
              strokeOpacity={0.5}
              strokeDasharray="4 4"
              label={{ value: reference.label, position: "insideTopRight", fontSize: 11, fill: "var(--muted)" }}
            />
          )}
          {!mini && (
            <ChartTooltip cursor content={<ChartTooltipContent formatter={tooltipRow(config, format)} />} />
          )}
          {!mini && series.length > 1 && <ChartLegend itemSorter={null} content={<ChartLegendContent className="flex-wrap gap-x-3 gap-y-1" />} />}
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              stackId={stacked ? "stack" : undefined}
              fill={`var(--color-${s.key})`}
              radius={radius(!stacked || i === series.length - 1)}
              maxBarSize={horizontal ? 20 : 32}
              isAnimationActive={false}
            >
              {barColor && series.length === 1 && data.map((d, j) => <Cell key={j} fill={barColor(d)} />)}
            </Bar>
          ))}
        </BarChart>
      </ChartContainer>
    </ChartFrame>
  );
}
