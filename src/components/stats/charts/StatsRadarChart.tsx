"use client";

import { PolarAngleAxis, PolarGrid, Radar, RadarChart } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { formatNumber } from "../format";
import { ChartFrame, hasNoData } from "./ChartFrame";
import { seriesConfig, tooltipRow, type Series, TOUCH_FOLLOWS_FINGER } from "./series";

type Props = {
  title: string;
  summary: string;
  data: Record<string, unknown>[];
  /** Axis label key of each row. */
  angleKey: string;
  /** First series is filled; later ones (e.g. the previous period) are outlined only. */
  series: Series[];
  mini?: boolean;
  height?: number;
  format?: (value: number) => string;
  emptyMessage?: string;
  isEmpty?: boolean;
};

export function StatsRadarChart({
  title,
  summary,
  data,
  angleKey,
  series,
  mini = false,
  height = mini ? 120 : 260,
  format = formatNumber,
  emptyMessage,
  isEmpty = hasNoData(data, series.map((s) => s.key)),
}: Props) {
  const config = seriesConfig(series);
  return (
    <ChartFrame title={title} summary={summary} isEmpty={isEmpty} emptyMessage={emptyMessage} mini={mini}>
      <ChartContainer config={config} className="mx-auto aspect-square" style={{ height }}>
        <RadarChart accessibilityLayer={!mini} throttledEvents={TOUCH_FOLLOWS_FINGER} data={data} outerRadius={mini ? "80%" : "70%"}>
          <PolarGrid />
          <PolarAngleAxis dataKey={angleKey} tick={mini ? false : { fontSize: 11 }} />
          {!mini && <ChartTooltip cursor={false} content={<ChartTooltipContent formatter={tooltipRow(config, format)} />} />}
          {!mini && series.length > 1 && <ChartLegend itemSorter={null} content={<ChartLegendContent className="flex-wrap gap-x-3 gap-y-1" />} />}
          {series.map((s, i) => (
            <Radar
              key={s.key}
              dataKey={s.key}
              stroke={`var(--color-${s.key})`}
              strokeWidth={2}
              strokeDasharray={i > 0 ? "4 3" : undefined}
              fill={`var(--color-${s.key})`}
              fillOpacity={i === 0 ? 0.35 : 0}
              isAnimationActive={false}
              // A hover point only where a tooltip gives the detail.
              activeDot={mini ? false : undefined}
            />
          ))}
        </RadarChart>
      </ChartContainer>
    </ChartFrame>
  );
}
