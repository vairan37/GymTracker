"use client";

import { Line, LineChart, YAxis } from "recharts";
import { ChartContainer, type ChartConfig } from "@/components/ui/chart";
import { chartColor } from "./series";

const config: ChartConfig = { value: { label: "Tendance", color: chartColor(1) } };

/** Inline trend for list rows: shape only. Fewer than two points draw nothing (a flat dot says nothing). */
export function Sparkline({
  values,
  label,
  width = 72,
  height = 28,
}: {
  values: number[];
  /** Accessible summary, e.g. "Charge de 60 à 72,5 kg sur 6 séances". */
  label: string;
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return <span aria-hidden className="inline-block" style={{ width, height }} />;
  const data = values.map((value, i) => ({ i, value }));
  return (
    <div role="img" aria-label={label} style={{ width, height }} className="shrink-0">
      <ChartContainer config={config} className="aspect-auto h-full w-full" initialDimension={{ width, height }}>
        <LineChart accessibilityLayer={false} data={data} margin={{ top: 3, right: 3, bottom: 3, left: 3 }}>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          {/* Shape only: no tooltip, so no hover point either. */}
          <Line dataKey="value" type="monotone" stroke="var(--color-value)" strokeWidth={2} dot={false} activeDot={false} isAnimationActive={false} />
        </LineChart>
      </ChartContainer>
    </div>
  );
}
