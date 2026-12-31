"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Trophy } from "lucide-react";
import {
  REP_RANGES,
  exerciseKeyStats,
  exerciseSessions,
  filterRows,
  inRange,
  latestDropSetSession,
  muscleGroupOf,
  muscleLabel,
  progressionModeOf,
  progressionSeries,
  repRangeSeries,
  sideComparison,
  usesDropSets,
  usesUnilateral,
  type ExerciseSession,
  type ProgressionMetric,
  type RepRangeKey,
} from "@/lib/stats";
import { formatAmount, SIDE_LABELS } from "@/lib/sets";
import { useStatsView } from "../StatsDataProvider";
import { StatsLink } from "../StatsLink";
import { CardioExerciseDetail } from "./CardioExerciseDetail";
import { StatCard } from "../StatCard";
import { KeyFigure } from "../KeyFigure";
import { ToggleGroup } from "../ToggleGroup";
import { EmptyState } from "../EmptyState";
import { StatsLineChart } from "../charts/StatsLineChart";
import { StatsBarChart } from "../charts/StatsBarChart";
import { chartColor } from "../charts/series";
import { formatLoad, formatNumber, formatShortDate, formatVolume, volumeAxis } from "../format";

const PERIOD_EMPTY = "Pas de séance de cet exo sur cette période";

/** `embedded`: shown beside the desktop table, which replaces the back link. */
export function ExerciseDetail({ exerciseId, embedded = false }: { exerciseId: string; embedded?: boolean }) {
  const { allRows, allCardioRows, range, dataset } = useStatsView();
  const bw = dataset.user.bodyWeightKg;
  const unit = dataset.user.units;
  const exercise = dataset.exercises[exerciseId];

  const stats = useMemo(() => {
    const exRows = allRows.filter((r) => r.exerciseId === exerciseId);
    // Sessions are built over all time, then cut to the period: a PR mark
    // means "best ever at that date", not "best since the period started".
    const all = exerciseSessions(exRows, bw);
    const sessions = all.filter((s) => inRange(s.day, range));
    return {
      exRows,
      periodRows: filterRows(exRows, range),
      sessions,
      mode: progressionModeOf(exRows),
      record: exerciseKeyStats(exRows, bw).pr,
      oneRepMax: sessions.reduce<number | null>((best, s) => (s.oneRepMax == null ? best : Math.max(best ?? 0, s.oneRepMax)), null),
    };
  }, [allRows, exerciseId, range, bw]);

  const back = (
    <StatsLink href="/stats/exercices" className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted">
      <ArrowLeft aria-hidden className="h-4 w-4" /> Exercices
    </StatsLink>
  );

  // Logged as a duration (cardio, planks): its own page.
  const cardio = allCardioRows.filter((r) => r.exerciseId === exerciseId);
  if (exercise && stats.exRows.length === 0 && cardio.length > 0) {
    return (
      <div className="space-y-3">
        {!embedded && back}
        <CardioExerciseDetail exercise={exercise} rows={cardio} range={range} />
      </div>
    );
  }

  if (!exercise || stats.exRows.length === 0) {
    return (
      <div className="space-y-4">
        {!embedded && back}
        <EmptyState message="Pas encore de données pour cet exo" detail="Fais-le pendant une séance pour suivre ta progression." />
      </div>
    );
  }

  const { sessions, mode, record } = stats;
  return (
    <div className="space-y-3">
      {!embedded && back}
      <div>
        <h2 className="text-xl font-heading font-bold capitalize">{exercise.name}</h2>
        <p className="text-sm capitalize text-muted">
          {muscleLabel(muscleGroupOf(exercise))} · {exercise.equipment}
          {mode === "unilateral" && " · unilatéral"}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <KeyFigure label="Record" value={formatLoad(record?.weight ?? null, unit)} detail={record ? recordDetail(record) : undefined} />
        <KeyFigure label="1RM estimé" value={formatLoad(stats.oneRepMax == null ? null : Math.round(stats.oneRepMax * 2) / 2, unit)} detail="Epley, sur la période" />
        <KeyFigure label="Séances" value={String(sessions.length)} detail="sur la période" />
      </div>

      <StatCard title="Progression">
        <LoadProgression sessions={sessions} unit={unit} />
      </StatCard>

      <StatCard title="Records par tranche de reps">
        <RepRangeRecords sessions={sessions} unit={unit} />
      </StatCard>

      <StatCard title="Volume">
        <StatsBarChart
          title={`Volume par séance (${volumeAxis(Math.max(0, ...sessions.map((s) => s.volume)), unit).unit})`}
          axisFormat={volumeAxis(Math.max(0, ...sessions.map((s) => s.volume)), unit).format}
          summary={volumeSummary(sessions, unit)}
          data={sessions.map((s) => ({ label: formatShortDate(s.day), volume: s.volume }))}
          xKey="label"
          series={[{ key: "volume", label: "Volume" }]}
          format={(v) => formatVolume(v, unit)}
          emptyMessage={PERIOD_EMPTY}
        />
      </StatCard>

      {usesDropSets(stats.exRows) && (
        <StatCard title="Dégressif">
          <DropSetChart rows={stats.periodRows} bw={bw} unit={unit} />
        </StatCard>
      )}

      {usesUnilateral(stats.exRows) && (
        <StatCard title="Gauche / droite">
          <SidesChart sessions={sessions} unit={unit} />
        </StatCard>
      )}
    </div>
  );
}

function recordDetail(record: { day: Date; side: "both" | "left" | "right" }): string {
  const side = record.side === "both" ? "" : ` · côté ${SIDE_LABELS[record.side]}`;
  return `${formatShortDate(record.day)}${side}`;
}

const PROGRESSION_METRICS = [
  { key: "load", label: "Charge max" },
  { key: "oneRepMax", label: "1RM estimé" },
] as const satisfies readonly { key: ProgressionMetric; label: string }[];

const MODE_SERIES = [
  { key: "bilateral", label: "Deux côtés" },
  { key: "unilateral", label: "Meilleur côté" },
] as const;

function LoadProgression({ sessions, unit }: { sessions: ExerciseSession[]; unit: string }) {
  const [metric, setMetric] = useState<ProgressionMetric>("load");
  const isLoad = metric === "load";
  const points = progressionSeries(sessions, metric);
  // The estimate is shown as the key figure is: to the nearest 0.5.
  const shown = (v: number) => (isLoad ? v : Math.round(v * 2) / 2);
  const prs = points.filter((p) => p.isPr).length;
  // Each session sits on its mode's line: a side alone is never joined to both arms.
  const data = points.map((p) => ({
    label: formatShortDate(p.day),
    date: formatShortDate(p.day),
    value: shown(p.value),
    [p.mode]: shown(p.value),
    mode: p.mode,
    reps: p.reps,
    sets: p.sets,
    isPr: p.isPr,
  }));
  const modes = MODE_SERIES.filter((m) => points.some((p) => p.mode === m.key));
  const mixed = modes.length > 1;
  const name = isLoad ? "Charge max" : "1RM estimé";
  const first = data[0]?.value ?? null;
  const last = data[data.length - 1]?.value ?? null;
  const onlyUnilateral = modes.length === 1 && modes[0].key === "unilateral";
  return (
    <>
      <ToggleGroup label="Mesure de la progression" options={PROGRESSION_METRICS} value={metric} onChange={setMetric} />
      <StatsLineChart
        title={`${isLoad ? "Charge max" : "1RM estimé (Epley)"} par séance${onlyUnilateral ? ", meilleur côté" : ""} (${unit})`}
        summary={
          data.length === 0
            ? "Aucune charge sur la période."
            : (mixed
                ? `${name} sur ${data.length} séances, à deux côtés ou un seul`
                : `${name} de ${formatLoad(first, unit)} à ${formatLoad(last, unit)} sur ${data.length} séances`) +
              (isLoad ? `, ${prs} record${prs > 1 ? "s" : ""} battu${prs > 1 ? "s" : ""}.` : ".")
        }
        data={data}
        xKey="label"
        series={mixed ? [...modes] : [{ key: "value", label: name }]}
        // PRs are records of load: marked on that curve only.
        markKey={isLoad ? "isPr" : undefined}
        format={(v) => formatLoad(v, unit)}
        emptyMessage={PERIOD_EMPTY}
        tooltip={(d) => (
          <div className="grid gap-0.5">
            <p className="font-medium text-foreground">{String(d.date)}</p>
            <p>
              {name}
              {mixed && (d.mode === "unilateral" ? ", meilleur côté" : ", deux côtés")}{" "}
              <span className="font-mono font-medium tabular-nums text-foreground">{formatLoad(d.value, unit)}</span>
              {d.isPr === true && (
                <span className="ml-1 inline-flex items-center gap-0.5 font-semibold text-foreground">
                  <Trophy aria-hidden className="h-3 w-3" /> PR
                </span>
              )}
            </p>
            <p>
              {isLoad && (
                <>
                  Reps <span className="font-mono tabular-nums text-foreground">{formatAmount(d.reps == null ? null : Number(d.reps))}</span> ·{" "}
                </>
              )}
              Séries <span className="font-mono tabular-nums text-foreground">{String(d.sets)}</span>
            </p>
          </div>
        )}
      />
      {isLoad && prs > 0 && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: chartColor(1) }} />
          Point = nouveau record
        </p>
      )}
      {!isLoad && <p className="mt-2 text-xs text-muted">Epley : charge × (1 + reps / 30), meilleure série de la séance.</p>}
    </>
  );
}

const hasValue = (p: { bilateral: number | null; left: number | null; right: number | null }) =>
  (p.bilateral ?? p.left ?? p.right) != null;

function RepRangeRecords({ sessions, unit }: { sessions: ExerciseSession[]; unit: string }) {
  // Open on the range with the most sessions in the period.
  const [range, setRange] = useState<RepRangeKey>(() => {
    let best: RepRangeKey = "9-14";
    let bestCount = 0;
    for (const r of REP_RANGES) {
      const count = repRangeSeries(sessions, r.key).filter(hasValue).length;
      if (count > bestCount) [best, bestCount] = [r.key, count];
    }
    return best;
  });
  // Each session in its own mode: both arms on one line, or each side on its own.
  const points = repRangeSeries(sessions, range).filter(hasValue);
  const data = points.map((p) => ({ label: formatShortDate(p.day), bilateral: p.bilateral, left: p.left, right: p.right }));
  const sided = points.some((p) => p.left != null || p.right != null);
  const both = points.some((p) => p.bilateral != null);
  const series = [
    ...(both ? [{ key: "bilateral", label: sided ? "Deux côtés" : "Meilleure charge" }] : []),
    ...(sided
      ? [
          { key: "left", label: "Gauche" },
          { key: "right", label: "Droite" },
        ]
      : []),
  ];
  const label = REP_RANGES.find((r) => r.key === range)!.label;
  const values = points.map((p) => Math.max(p.bilateral ?? 0, p.left ?? 0, p.right ?? 0));

  return (
    <>
      <ToggleGroup label="Tranche de reps" options={REP_RANGES} value={range} onChange={setRange} />
      <StatsLineChart
        title={`Meilleure charge à ${label} (${unit})`}
        summary={
          values.length === 0
            ? `Aucune série à ${label} sur la période.`
            : `Meilleure charge à ${label} : de ${formatLoad(values[0], unit)} à ${formatLoad(values[values.length - 1], unit)} sur ${values.length} séances, record ${formatLoad(Math.max(...values), unit)}.`
        }
        data={data}
        xKey="label"
        series={series}
        format={(v) => formatLoad(v, unit)}
        emptyMessage={`Aucune série à ${label} sur cette période`}
      />
    </>
  );
}

function volumeSummary(sessions: ExerciseSession[], unit: string): string {
  if (sessions.length === 0) return "Aucune séance sur la période.";
  const total = sessions.reduce((s, x) => s + x.volume, 0);
  const max = Math.max(...sessions.map((s) => s.volume));
  return `Volume de ${formatVolume(total, unit)} sur ${sessions.length} séances, au plus ${formatVolume(max, unit)} en une séance.`;
}

function DropSetChart({ rows, bw, unit }: { rows: Parameters<typeof latestDropSetSession>[0]; bw: number | null; unit: string }) {
  const session = latestDropSetSession(rows, bw);
  const unilateral = session?.sets.some((set) => set.steps.some((s) => s.weightRight != null)) ?? false;
  // One bar per step, in order: "S3" is the main step, "S3 ↓1" its first drop.
  const data = (session?.sets ?? []).flatMap((set) =>
    set.steps.map((s) => ({
      label: s.dropIndex === 0 ? `S${set.setNumber}` : `S${set.setNumber} ↓${s.dropIndex}`,
      weight: s.weight,
      weightRight: s.weightRight,
      drop: s.dropIndex > 0,
    }))
  );
  const drops = data.filter((d) => d.drop).length;
  return (
    <>
      <StatsBarChart
        title={`Charge par série${session ? `, séance du ${formatShortDate(session.day)}` : ""} (${unit})`}
        summary={
          session
            ? `${session.sets.length} séries dont ${drops} palier${drops > 1 ? "s" : ""} dégressif${drops > 1 ? "s" : ""}, de ${formatLoad(Math.max(...data.map((d) => d.weight)), unit)} à ${formatLoad(Math.min(...data.map((d) => d.weight)), unit)}.`
            : "Aucune série dégressive sur la période."
        }
        data={data}
        xKey="label"
        series={
          unilateral
            ? [
                { key: "weight", label: "Gauche" },
                { key: "weightRight", label: "Droite" },
              ]
            : [{ key: "weight", label: "Charge" }]
        }
        barColor={unilateral ? undefined : (d) => (d.drop ? chartColor(2) : chartColor(1))}
        format={(v) => formatLoad(v, unit)}
        isEmpty={!session}
        emptyMessage="Aucune série dégressive sur cette période"
      />
      {session && !unilateral && (
        <ul className="mt-2 flex gap-4 text-xs text-muted">
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: chartColor(1) }} /> Série
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: chartColor(2) }} /> Palier dégressif
          </li>
        </ul>
      )}
    </>
  );
}

function SidesChart({ sessions, unit }: { sessions: ExerciseSession[]; unit: string }) {
  const sides = sideComparison(sessions);
  const data = sides.map((s) => ({ label: formatShortDate(s.day), left: s.left, right: s.right }));
  const last = sides[sides.length - 1];
  const gap = last && last.left != null && last.right != null ? last.left - last.right : null;
  return (
    <StatsBarChart
      title={`Charge max par côté (${unit})`}
      summary={
        !last
          ? "Aucune série unilatérale sur la période."
          : `Dernière séance : gauche ${formatLoad(last.left, unit)}, droite ${formatLoad(last.right, unit)}` +
            (gap == null || gap === 0 ? ", équilibré." : `, écart de ${formatNumber(Math.abs(gap))} ${unit} en faveur du côté ${gap > 0 ? "gauche" : "droit"}.`)
      }
      data={data}
      xKey="label"
      series={[
        { key: "left", label: "Gauche" },
        { key: "right", label: "Droite" },
      ]}
      format={(v) => formatLoad(v, unit)}
      emptyMessage="Aucune série unilatérale sur cette période"
    />
  );
}
