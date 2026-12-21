"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { formatNumber } from "../format";
import { ChartFrame, hasNoData } from "./ChartFrame";
import { niceTicks, seriesConfig, tooltipRow, type Series, TOUCH_FOLLOWS_FINGER } from "./series";

/** `T` is the row type: `tooltip` gets the rows as the caller built them, no cast needed. */
type Props<T extends Record<string, unknown>> = {
  title: string;
  summary: string;
  data: T[];
  xKey: string;
  series: Series[];
  /** Rows where this field is true get a marked point (PRs). */
  markKey?: string;
  /** Replaces the default tooltip rows (e.g. charge, reps, sets and date of a session). */
  tooltip?: (datum: T) => React.ReactNode;
  mini?: boolean;
  /** The surrounding card already shows the title. */
  hideTitle?: boolean;
  height?: number;
  /** Tooltip values, with their unit. */
  format?: (value: number) => string;
  /** Axis ticks, without unit (the title carries it). */
  axisFormat?: (value: number) => string;
  emptyMessage?: string;
  isEmpty?: boolean;
};

type DotProps = { cx?: number; cy?: number; payload?: Record<string, unknown>; index?: number };

export function StatsLineChart<T extends Record<string, unknown>>({
  title,
  summary,
  data,
  xKey,
  series,
  markKey,
  tooltip,
  mini = false,
  hideTitle = false,
  height = mini ? 72 : 200,
  format = formatNumber,
  axisFormat = formatNumber,
  emptyMessage,
  isEmpty = hasNoData(data, series.map((s) => s.key)),
}: Props<T>) {
  const config = seriesConfig(series);
  const ticks = niceTicks(data.flatMap((d) => series.map((s) => d[s.key]).filter((v): v is number => typeof v === "number")));
  return (
    <ChartFrame title={title} summary={summary} isEmpty={isEmpty} emptyMessage={emptyMessage} mini={mini} hideTitle={hideTitle}>
      <ChartContainer config={config} className="aspect-auto w-full" style={{ height }}>
        <LineChart accessibilityLayer={!mini} throttledEvents={TOUCH_FOLLOWS_FINGER} data={data} margin={mini ? { top: 4, right: 4, bottom: 4, left: 4 } : { top: 12, right: 12, bottom: 0, left: 0 }}>
          {!mini && <CartesianGrid vertical={false} />}
          <XAxis dataKey={xKey} hide={mini} tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
          <YAxis
            hide={mini}
            tickLine={false}
            axisLine={false}
            width={36}
            domain={[ticks[0], ticks[ticks.length - 1]]}
            ticks={ticks}
            tickFormatter={(v: number) => axisFormat(v)}
          />
          {!mini && (
            <ChartTooltip
              cursor
              content={
                tooltip ? (
                  <ChartTooltipContent
                    hideLabel
                    formatter={(_v, _n, item, index) =>
                      index === 0 ? tooltip(item.payload) : null
                    }
                  />
                ) : (
                  <ChartTooltipContent formatter={tooltipRow(config, format)} />
                )
              }
            />
          )}
          {!mini && series.length > 1 && <ChartLegend itemSorter={null} content={<ChartLegendContent className="flex-wrap gap-x-3 gap-y-1" />} />}
          {series.map((s) => {
            // A series with a single value draws no line: show it as a dot.
            const lone = !mini && data.filter((d) => typeof d[s.key] === "number").length === 1;
            return (
            <Line
              key={s.key}
              dataKey={s.key}
              type="monotone"
              stroke={`var(--color-${s.key})`}
              strokeWidth={2}
              strokeDasharray={s.dashed ? "5 4" : undefined}
              connectNulls
              isAnimationActive={false}
              activeDot={mini ? false : { r: 5, strokeWidth: 2, stroke: "var(--background)" }}
              dot={
                (markKey || lone) && !mini
                  ? ({ cx, cy, payload, index }: DotProps) =>
                      (lone ? typeof payload?.[s.key] === "number" : payload?.[markKey!] === true) && cx != null && cy != null ? (
                        <circle
                          key={index}
                          cx={cx}
                          cy={cy}
                          r={5}
                          fill={`var(--color-${s.key})`}
                          stroke="var(--background)"
                          strokeWidth={2}
                        />
                      ) : (
                        <g key={index} />
                      )
                  : false
              }
            />
            );
          })}
        </LineChart>
      </ChartContainer>
    </ChartFrame>
  );
}
