"use client";

import { useRef, useState } from "react";

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

export function Sparkline({
  values,
  dates,
  unit = "kg",
}: {
  values: number[];
  /** ISO date strings, same length/order as values. */
  dates: string[];
  unit?: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  if (values.length < 2) return null;

  const width = 320;
  const height = 150;
  const padLeft = 30;
  const padRight = 8;
  const padTop = 16;
  const padBottom = 20;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;

  const max = Math.max(...values);
  const min = Math.min(...values);
  const last = values[values.length - 1];
  // Round up to a clean gridline instead of stretching the axis to the
  // data's own min/max — a 2.5kg PR shouldn't look like a 100% swing.
  const axisMax = Math.max(10, Math.ceil(max / 10) * 10);

  const xFor = (i: number) =>
    values.length === 1 ? padLeft + plotWidth / 2 : padLeft + (i / (values.length - 1)) * plotWidth;
  const yFor = (v: number) => padTop + plotHeight - (v / axisMax) * plotHeight;

  const linePoints = values.map((v, i) => `${xFor(i)},${yFor(v)}`).join(" ");
  const areaPoints = `${xFor(0)},${yFor(0)} ${linePoints} ${xFor(values.length - 1)},${yFor(0)}`;

  function nearestIndex(clientX: number) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const relX = ((clientX - rect.left) / rect.width) * width;
    let closest = 0;
    let closestDist = Infinity;
    for (let i = 0; i < values.length; i++) {
      const d = Math.abs(xFor(i) - relX);
      if (d < closestDist) {
        closestDist = d;
        closest = i;
      }
    }
    return closest;
  }

  const active = activeIndex != null ? { value: values[activeIndex], date: dates[activeIndex] } : null;

  return (
    <div>
      <div className="flex items-baseline gap-4">
        <Stat label="Min" value={min} unit={unit} />
        <Stat label="Max" value={max} unit={unit} />
        <Stat label="Dernière" value={last} unit={unit} />
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        className="mt-2 w-full touch-none text-accent"
        onPointerDown={(e) => setActiveIndex(nearestIndex(e.clientX))}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse" || activeIndex != null) {
            setActiveIndex(nearestIndex(e.clientX));
          }
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") setActiveIndex(null);
        }}
      >
        <line x1={padLeft} y1={yFor(0)} x2={width - padRight} y2={yFor(0)} className="stroke-border" strokeWidth={1} />
        <line
          x1={padLeft}
          y1={yFor(axisMax)}
          x2={width - padRight}
          y2={yFor(axisMax)}
          className="stroke-border"
          strokeWidth={1}
        />
        <text x={padLeft - 6} y={yFor(0) + 3} textAnchor="end" className="fill-muted" fontSize={10}>
          0
        </text>
        <text x={padLeft - 6} y={yFor(axisMax) + 3} textAnchor="end" className="fill-muted" fontSize={10}>
          {axisMax}
        </text>

        <polygon points={areaPoints} fill="currentColor" opacity={0.1} stroke="none" />
        <polyline
          points={linePoints}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {values.map((v, i) => (
          <g key={i}>
            {/* Transparent hit target, bigger than the visible dot. */}
            <circle cx={xFor(i)} cy={yFor(v)} r={12} fill="transparent" />
            <circle cx={xFor(i)} cy={yFor(v)} r={4} fill="currentColor" className="stroke-surface" strokeWidth={2} />
          </g>
        ))}

        <text
          x={xFor(values.length - 1)}
          y={Math.max(padTop - 4, yFor(last) - 10)}
          textAnchor="end"
          className="fill-foreground"
          fontSize={11}
          fontWeight={600}
        >
          {last} {unit}
        </text>

        <text x={xFor(0)} y={height - 4} textAnchor="start" className="fill-muted" fontSize={10}>
          {dateFormatter.format(new Date(dates[0]))}
        </text>
        <text x={xFor(values.length - 1)} y={height - 4} textAnchor="end" className="fill-muted" fontSize={10}>
          {dateFormatter.format(new Date(dates[dates.length - 1]))}
        </text>

        {active && activeIndex != null && (
          <g>
            <line
              x1={xFor(activeIndex)}
              y1={padTop}
              x2={xFor(activeIndex)}
              y2={height - padBottom}
              className="stroke-border"
              strokeWidth={1}
            />
            <circle
              cx={xFor(activeIndex)}
              cy={yFor(active.value)}
              r={5}
              fill="currentColor"
              className="stroke-surface"
              strokeWidth={2}
            />
          </g>
        )}
      </svg>

      <p className="mt-1 h-4 text-center text-xs text-muted">
        {active && (
          <>
            {dateFormatter.format(new Date(active.date))} ·{" "}
            <span className="font-semibold text-foreground">
              {active.value} {unit}
            </span>
          </>
        )}
      </p>
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: number; unit: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="font-semibold">
        {value} <span className="text-xs font-normal text-muted">{unit}</span>
      </p>
    </div>
  );
}
