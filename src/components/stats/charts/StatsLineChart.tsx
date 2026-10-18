"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { formatNumber } from "../format";
import { ChartFrame, hasNoData } from "./ChartFrame";
import { seriesConfig, tooltipRow, type Series } from "./series";

type Props = {
  title: string;
  summary: string;
  data: Record<string, unknown>[];
  xKey: string;
  series: Series[];
  /** Rows where this field is true get a marked point (PRs). */
  markKey?: string;
  /** Replaces the default tooltip rows (e.g. charge, reps, sets and date of a session). */
  tooltip?: (datum: Record<string, unknown>) => React.ReactNode;
  mini?: boolean;
  height?: number;
  format?: (value: number) => string;
  emptyMessage?: string;
  isEmpty?: boolean;
};

type DotProps = { cx?: number; cy?: number; payload?: Record<string, unknown>; index?: number };

export function StatsLineChart({
  title,
  summary,
  data,
  xKey,
  series,
  markKey,
  tooltip,
  mini = false,
  height = mini ? 72 : 200,
  format = formatNumber,
  emptyMessage,
  isEmpty = hasNoData(data, series.map((s) => s.key)),
}: Props) {
  const config = seriesConfig(series);
  return (
    <ChartFrame title={title} summary={summary} isEmpty={isEmpty} emptyMessage={emptyMessage} mini={mini}>
      <ChartContainer config={config} className="aspect-auto w-full" style={{ height }}>
        <LineChart data={data} margin={mini ? { top: 4, right: 4, bottom: 4, left: 4 } : { top: 12, right: 12, bottom: 0, left: 0 }}>
          {!mini && <CartesianGrid vertical={false} />}
          <XAxis dataKey={xKey} hide={mini} tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
          <YAxis
            hide={mini}
            tickLine={false}
            axisLine={false}
            width={44}
            domain={["auto", "auto"]}
            tickFormatter={(v: number) => format(v)}
          />
          {!mini && (
            <ChartTooltip
              cursor
              content={
                tooltip ? (
                  <ChartTooltipContent
                    hideLabel
                    formatter={(_v, _n, item, index) =>
                      index === 0 ? tooltip((item as { payload: Record<string, unknown> }).payload) : null
                    }
                  />
                ) : (
                  <ChartTooltipContent formatter={tooltipRow(config, format)} />
                )
              }
            />
          )}
          {!mini && series.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
          {series.map((s) => (
            <Line
              key={s.key}
              dataKey={s.key}
              type="monotone"
              stroke={`var(--color-${s.key})`}
              strokeWidth={2}
              connectNulls
              isAnimationActive={!mini}
              activeDot={mini ? false : { r: 5, strokeWidth: 2, stroke: "var(--background)" }}
              dot={
                markKey && !mini
                  ? ({ cx, cy, payload, index }: DotProps) =>
                      payload?.[markKey] === true && cx != null && cy != null ? (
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
          ))}
        </LineChart>
      </ChartContainer>
    </ChartFrame>
  );
}
