"use client";

import { useRef, useState } from "react";

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });

/** One line. A null value is a session without data for it (no dot, the line skips it). */
export type SparklineSeries = { label?: string; values: (number | null)[]; dashed?: boolean };

export function Sparkline({
  series,
  dates,
  unit = "kg",
}: {
  /** One series, or several sharing the dates (e.g. G and D). */
  series: SparklineSeries[];
  /** ISO date strings, same length/order as each series' values. */
  dates: string[];
  unit?: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  if (dates.length < 2) return null;

  const width = 320;
  const height = 150;
  const padLeft = 30;
  const padRight = 8;
  const padTop = 16;
  const padBottom = 20;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  const multi = series.length > 1;

  const present = (values: (number | null)[]) => values.filter((v): v is number => v != null);
  const allValues = series.flatMap((s) => present(s.values));
  const max = Math.max(...allValues);
  // Round up to a clean gridline instead of stretching the axis to the
  // data's own min/max — a 2.5kg PR shouldn't look like a 100% swing.
  const axisMax = Math.max(10, Math.ceil(max / 10) * 10);

  const xFor = (i: number) =>
    dates.length === 1 ? padLeft + plotWidth / 2 : padLeft + (i / (dates.length - 1)) * plotWidth;
  const yFor = (v: number) => padTop + plotHeight - (v / axisMax) * plotHeight;

  const lastIndex = dates.length - 1;
  const lines = series.map((s) => {
    const points = s.values.flatMap((v, i) => (v == null ? [] : [{ v, i }]));
    const linePoints = points.map(({ v, i }) => `${xFor(i)},${yFor(v)}`).join(" ");
    const first = points[0];
    const last = points[points.length - 1];
    const areaPoints = first ? `${xFor(first.i)},${yFor(0)} ${linePoints} ${xFor(last.i)},${yFor(0)}` : "";
    const vals = present(s.values);
    return { ...s, points, linePoints, areaPoints, min: Math.min(...vals), max: Math.max(...vals), last: last?.v ?? null };
  });

  function nearestIndex(clientX: number) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const relX = ((clientX - rect.left) / rect.width) * width;
    let closest = 0;
    let closestDist = Infinity;
    for (let i = 0; i < dates.length; i++) {
      const d = Math.abs(xFor(i) - relX);
      if (d < closestDist) {
        closestDist = d;
        closest = i;
      }
    }
    return closest;
  }

  /** "60", or "G 12 / D 10" across series. */
  const joined = (pickValue: (line: (typeof lines)[number]) => number | null) =>
    lines.map((l) => `${l.label ? `${l.label} ` : ""}${pickValue(l) ?? "–"}`).join(" / ");

  return (
    <div>
      <div className="flex items-baseline gap-4">
        {!multi && <Stat label="Min" value={String(lines[0].min)} unit={unit} />}
        <Stat label="Max" value={joined((l) => l.max)} unit={unit} />
        <Stat label="Dernière" value={joined((l) => l.last)} unit={unit} />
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

        {lines.map((l, si) => (
          <g key={si}>
            {/* One shaded area is enough; a second one would muddy the first. */}
            {si === 0 && <polygon points={l.areaPoints} fill="currentColor" opacity={0.1} stroke="none" />}
            <polyline
              points={l.linePoints}
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={l.dashed ? "5 4" : undefined}
            />
            {l.points.map(({ v, i }) => (
              <g key={i}>
                {/* Transparent hit target, bigger than the visible dot. */}
                <circle cx={xFor(i)} cy={yFor(v)} r={12} fill="transparent" />
                <circle
                  cx={xFor(i)}
                  cy={yFor(v)}
                  r={4}
                  fill={l.dashed ? "var(--color-surface, white)" : "currentColor"}
                  stroke={l.dashed ? "currentColor" : undefined}
                  className={l.dashed ? undefined : "stroke-surface"}
                  strokeWidth={2}
                />
              </g>
            ))}
          </g>
        ))}

        {!multi && lines[0].last != null && (
          <text
            x={xFor(lastIndex)}
            y={Math.max(padTop - 4, yFor(lines[0].last) - 10)}
            textAnchor="end"
            className="fill-foreground"
            fontSize={11}
            fontWeight={600}
          >
            {lines[0].last} {unit}
          </text>
        )}

        <text x={xFor(0)} y={height - 4} textAnchor="start" className="fill-muted" fontSize={10}>
          {dateFormatter.format(new Date(dates[0]))}
        </text>
        <text x={xFor(lastIndex)} y={height - 4} textAnchor="end" className="fill-muted" fontSize={10}>
          {dateFormatter.format(new Date(dates[lastIndex]))}
        </text>

        {activeIndex != null && (
          <g>
            <line
              x1={xFor(activeIndex)}
              y1={padTop}
              x2={xFor(activeIndex)}
              y2={height - padBottom}
              className="stroke-border"
              strokeWidth={1}
            />
            {lines.map((l, si) => {
              const v = l.values[activeIndex];
              return v == null ? null : (
                <circle
                  key={si}
                  cx={xFor(activeIndex)}
                  cy={yFor(v)}
                  r={5}
                  fill="currentColor"
                  className="stroke-surface"
                  strokeWidth={2}
                />
              );
            })}
          </g>
        )}
      </svg>

      {multi && (
        <div className="mt-1 flex justify-center gap-4 text-[11px] text-muted">
          {lines.map((l, si) => (
            <span key={si} className="flex items-center gap-1">
              <svg width="18" height="6" className="text-accent" aria-hidden>
                <line x1="1" y1="3" x2="17" y2="3" stroke="currentColor" strokeWidth="2" strokeDasharray={l.dashed ? "4 3" : undefined} />
              </svg>
              {l.label}
            </span>
          ))}
        </div>
      )}

      <p className="mt-1 h-4 text-center text-xs text-muted">
        {activeIndex != null && (
          <>
            {dateFormatter.format(new Date(dates[activeIndex]))} ·{" "}
            <span className="font-semibold text-foreground">
              {joined((l) => l.values[activeIndex])} {unit}
            </span>
          </>
        )}
      </p>
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div>
      <p className="text-xs text-muted">{label}</p>
      <p className="font-semibold">
        {value} <span className="text-xs font-normal text-muted">{unit}</span>
      </p>
    </div>
  );
}
