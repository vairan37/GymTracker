"use client";

import { useState } from "react";
import clsx from "clsx";
import { Sparkline } from "@/components/history/Sparkline";
import { REP_RANGES, type RepRangeKey } from "@/lib/stats";

export type SessionMetrics = {
  /** ISO date string. */
  date: string;
  maxWeight: number;
  volume: number;
  /** Best Epley estimate across the session's sets, null if no set had reps. */
  oneRepMax: number | null;
  /** Heaviest weight lifted per rep range this session; absent when no set fell in the range. */
  prByRange: Partial<Record<RepRangeKey, number>>;
};

const METRICS = [
  { key: "max", label: "Max", title: "Charge max par séance" },
  { key: "volume", label: "Volume", title: "Volume total par séance (poids × reps)" },
  { key: "1rm", label: "1RM", title: "1RM estimé (Epley)" },
  { key: "pr", label: "PR", title: "Meilleure charge par tranche de reps" },
] as const;

type MetricKey = (typeof METRICS)[number]["key"];

const round1 = (n: number) => Math.round(n * 10) / 10;

export function ExerciseProgressChart({ sessions }: { sessions: SessionMetrics[] }) {
  const [metric, setMetric] = useState<MetricKey>("max");
  const [range, setRange] = useState<RepRangeKey>("8-12");

  const points: { value: number; date: string }[] = sessions.flatMap((s) => {
    let value: number | null | undefined;
    if (metric === "max") value = s.maxWeight;
    else if (metric === "volume") value = s.volume;
    else if (metric === "1rm") value = s.oneRepMax;
    else value = s.prByRange[range];
    return value == null ? [] : [{ value: round1(value), date: s.date }];
  });

  const current = METRICS.find((m) => m.key === metric)!;

  return (
    <section className="mt-4 rounded-2xl border border-border bg-surface p-4">
      <div role="tablist" aria-label="Calcul affiché" className="flex gap-1 rounded-btn bg-background p-1">
        {METRICS.map((m) => (
          <button
            key={m.key}
            role="tab"
            aria-selected={metric === m.key}
            onClick={() => setMetric(m.key)}
            className={clsx(
              "flex-1 rounded-sm py-1.5 text-sm font-semibold",
              metric === m.key ? "bg-accent text-accent-foreground" : "text-muted"
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      {metric === "pr" && (
        <div className="mt-3 flex flex-wrap gap-2">
          {REP_RANGES.map((r) => (
            <button
              key={r.key}
              aria-pressed={range === r.key}
              onClick={() => setRange(r.key)}
              className={clsx(
                "rounded-full border px-3 py-1 text-xs font-semibold",
                range === r.key ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted"
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}

      <h2 className="mt-3 text-sm font-medium text-muted">{current.title}</h2>
      <div className="mt-2">
        {points.length >= 2 ? (
          <Sparkline
            key={metric === "pr" ? `pr-${range}` : metric}
            values={points.map((p) => p.value)}
            dates={points.map((p) => p.date)}
            unit="kg"
          />
        ) : (
          <p className="py-8 text-center text-sm text-muted">
            {points.length === 1
              ? `Une seule séance pour l'instant : ${points[0].value} kg.`
              : "Pas encore de séries pour ce calcul."}
          </p>
        )}
      </div>
    </section>
  );
}
