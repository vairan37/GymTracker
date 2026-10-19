"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { formatNumber } from "../format";
import { ChartFrame, hasNoData } from "./ChartFrame";
import { seriesConfig, tooltipRow, type Series, TOUCH_FOLLOWS_FINGER } from "./series";

type Props = {
  title: string;
  summary: string;
  data: Record<string, unknown>[];
  /** Category key of each row (usually a bucket label). */
  xKey: string;
  series: Series[];
  stacked?: boolean;
  /** Dashboard size: shape only, no axes, grid or tooltip. */
  mini?: boolean;
  height?: number;
  /** Tooltip values, with their unit. */
  format?: (value: number) => string;
  /** Axis ticks, without unit (the title carries it). */
  axisFormat?: (value: number) => string;
  emptyMessage?: string;
  isEmpty?: boolean;
};

export function StatsAreaChart({
  title,
  summary,
  data,
  xKey,
  series,
  stacked = false,
  mini = false,
  height = mini ? 72 : 200,
  format = formatNumber,
  axisFormat = formatNumber,
  emptyMessage,
  isEmpty = hasNoData(data, series.map((s) => s.key)),
}: Props) {
  const config = seriesConfig(series);
  return (
    <ChartFrame title={title} summary={summary} isEmpty={isEmpty} emptyMessage={emptyMessage} mini={mini}>
      <ChartContainer config={config} className="aspect-auto w-full" style={{ height }}>
        <AreaChart accessibilityLayer={!mini} throttledEvents={TOUCH_FOLLOWS_FINGER} data={data} margin={mini ? { top: 4, right: 0, bottom: 0, left: 0 } : { top: 8, right: 8, bottom: 0, left: 0 }}>
          {!mini && <CartesianGrid vertical={false} />}
          <XAxis dataKey={xKey} hide={mini} tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
          <YAxis hide={mini} tickLine={false} axisLine={false} width={36} tickFormatter={(v: number) => axisFormat(v)} />
          {!mini && (
            <ChartTooltip cursor content={<ChartTooltipContent formatter={tooltipRow(config, format)} />} />
          )}
          {!mini && series.length > 1 && <ChartLegend itemSorter={null} content={<ChartLegendContent className="flex-wrap gap-x-3 gap-y-1" />} />}
          {series.map((s) => (
            <Area
              key={s.key}
              dataKey={s.key}
              type="monotone"
              stackId={stacked ? "stack" : undefined}
              stroke={`var(--color-${s.key})`}
              strokeWidth={2}
              fill={`var(--color-${s.key})`}
              fillOpacity={stacked ? 0.5 : 0.15}
              isAnimationActive={false}
              // A hover point only where a tooltip gives the detail.
              activeDot={mini ? false : undefined}
            />
          ))}
        </AreaChart>
      </ChartContainer>
    </ChartFrame>
  );
}
