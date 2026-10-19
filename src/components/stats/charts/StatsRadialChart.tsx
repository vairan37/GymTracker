"use client";

import { Label, PolarAngleAxis, RadialBar, RadialBarChart } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { ChartFrame } from "./ChartFrame";
import { chartColor } from "./series";

/** Progress toward a target, with "value/target" in the middle. 0 is a valid reading, not an empty chart. */
export function StatsRadialChart({
  title,
  summary,
  value,
  target,
  caption,
  mini = false,
  size = mini ? 96 : 160,
  isEmpty = false,
  emptyMessage,
}: {
  title: string;
  summary: string;
  value: number;
  target: number;
  /** Small line under the figure ("séances"). */
  caption?: string;
  mini?: boolean;
  size?: number;
  isEmpty?: boolean;
  emptyMessage?: string;
}) {
  const config: ChartConfig = { progress: { label: title, color: chartColor(1) } };
  const data = [{ key: "progress", value: Math.min(value, target), fill: "var(--color-progress)" }];
  return (
    <ChartFrame title={title} summary={summary} isEmpty={isEmpty} emptyMessage={emptyMessage} mini={mini}>
      <ChartContainer config={config} className="mx-auto aspect-square" style={{ height: size }}>
        <RadialBarChart accessibilityLayer={!mini} data={data} startAngle={90} endAngle={-270} innerRadius="78%" outerRadius="100%" barSize={mini ? 8 : 12}>
          <PolarAngleAxis type="number" domain={[0, Math.max(1, target)]} tick={false} axisLine={false} />
          <RadialBar dataKey="value" background cornerRadius={8} isAnimationActive={false}>
            <Label
              content={({ viewBox }) => {
                if (!viewBox || !("cx" in viewBox) || viewBox.cx == null || viewBox.cy == null) return null;
                return (
                  <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                    <tspan x={viewBox.cx} y={viewBox.cy} className={`fill-foreground font-heading font-extrabold ${mini ? "text-lg" : "text-3xl"}`}>
                      {value}/{target}
                    </tspan>
                    {caption && !mini && (
                      <tspan x={viewBox.cx} y={viewBox.cy + 22} className="fill-muted-foreground text-xs">
                        {caption}
                      </tspan>
                    )}
                  </text>
                );
              }}
            />
          </RadialBar>
        </RadialBarChart>
      </ChartContainer>
    </ChartFrame>
  );
}
