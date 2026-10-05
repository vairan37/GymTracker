"use client";

import { useState } from "react";
import clsx from "clsx";
import { Sparkline, type SparklineSeries } from "@/components/history/Sparkline";
import { REP_RANGES, type LiftStats, type RepRangeKey } from "@/lib/stats";
import { SIDE_LABELS } from "@/lib/sets";

export type SessionMetrics = {
  /** ISO date string. */
  date: string;
  /** Every step and every side — comparable across modes. */
  volume: number;
  /** Records per side; null when the session had no main step that way. */
  bilateral: LiftStats | null;
  left: LiftStats | null;
  right: LiftStats | null;
};

const METRICS = [
  { key: "max", label: "Max", title: "Charge max par séance" },
  { key: "volume", label: "Volume", title: "Volume total par séance (poids × reps)" },
  { key: "1rm", label: "1RM", title: "1RM estimé (Epley)" },
  { key: "pr", label: "PR", title: "Meilleure charge par tranche de reps" },
] as const;

type MetricKey = (typeof METRICS)[number]["key"];
type Mode = "bilateral" | "unilateral";

const round1 = (n: number) => Math.round(n * 10) / 10;
const isUnilateral = (s: SessionMetrics) => s.left != null || s.right != null;

export function ExerciseProgressChart({ sessions }: { sessions: SessionMetrics[] }) {
  const hasBilateral = sessions.some((s) => s.bilateral);
  const hasUnilateral = sessions.some(isUnilateral);
  const latest = sessions[sessions.length - 1];

  const [metric, setMetric] = useState<MetricKey>("max");
  const [range, setRange] = useState<RepRangeKey>("8-12");
  // Start on the mode of the latest session.
  const [mode, setMode] = useState<Mode>(() =>
    !hasBilateral || (latest && !latest.bilateral && isUnilateral(latest)) ? "unilateral" : "bilateral"
  );

  // Records never compare a side with a bilateral set: each mode gets its
  // own series, the unilateral one split into G and D. Volume is total load
  // moved, so it stays one series across modes.
  const pick = (stats: LiftStats | null): number | null => {
    if (!stats) return null;
    if (metric === "max") return stats.maxWeight;
    if (metric === "1rm") return stats.oneRepMax;
    return stats.prByRange[range] ?? null;
  };
  const allSeries: SparklineSeries[] =
    metric === "volume"
      ? [{ values: sessions.map((s) => s.volume) }]
      : mode === "bilateral"
        ? [{ values: sessions.map((s) => pick(s.bilateral)) }]
        : [
            { label: SIDE_LABELS.left, values: sessions.map((s) => pick(s.left)) },
            { label: SIDE_LABELS.right, values: sessions.map((s) => pick(s.right)), dashed: true },
          ];

  // Keep the sessions where at least one series has a value.
  const kept = sessions.map((_, i) => i).filter((i) => allSeries.some((se) => se.values[i] != null));
  const dates = kept.map((i) => sessions[i].date);
  const series = allSeries.map((se) => ({
    ...se,
    values: kept.map((i) => (se.values[i] == null ? null : round1(se.values[i]!))),
  }));

  const current = METRICS.find((m) => m.key === metric)!;
  const showModeToggle = metric !== "volume" && hasBilateral && hasUnilateral;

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

      {(showModeToggle || metric === "pr") && (
        <div className="mt-3 flex flex-wrap gap-2">
          {showModeToggle &&
            (
              [
                { key: "bilateral", label: "Bilatéral" },
                { key: "unilateral", label: `Unilatéral (${SIDE_LABELS.left} / ${SIDE_LABELS.right})` },
              ] as const
            ).map((m) => (
              <Chip key={m.key} active={mode === m.key} onClick={() => setMode(m.key)}>
                {m.label}
              </Chip>
            ))}
          {metric === "pr" &&
            REP_RANGES.map((r) => (
              <Chip key={r.key} active={range === r.key} onClick={() => setRange(r.key)}>
                {r.label}
              </Chip>
            ))}
        </div>
      )}

      <h2 className="mt-3 text-sm font-medium text-muted">
        {current.title}
        {series.length > 1 && ` · ${SIDE_LABELS.left} / ${SIDE_LABELS.right}`}
      </h2>
      <div className="mt-2">
        {dates.length >= 2 ? (
          <Sparkline
            key={`${metric}-${range}-${mode}`}
            series={series}
            dates={dates}
            unit="kg"
          />
        ) : (
          <p className="py-8 text-center text-sm text-muted">
            {dates.length === 1
              ? `Une seule séance pour l'instant : ${series
                  .map((se) => `${se.label ? `${se.label} ` : ""}${se.values[0] ?? "–"}`)
                  .join(" / ")} kg.`
              : "Pas encore de séries pour ce calcul."}
          </p>
        )}
      </div>
    </section>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        "rounded-full border px-3 py-1 text-xs font-semibold",
        active ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted"
      )}
    >
      {children}
    </button>
  );
}
