"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Trophy } from "lucide-react";
import clsx from "clsx";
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
  repRangeSeries,
  sideComparison,
  usesDropSets,
  usesUnilateral,
  type ExerciseSession,
  type RepRangeKey,
} from "@/lib/stats";
import { SIDE_LABELS } from "@/lib/sets";
import { useStatsView } from "../StatsDataProvider";
import { StatsLink } from "../StatsLink";
import { StatCard } from "../StatCard";
import { EmptyState } from "../EmptyState";
import { StatsLineChart } from "../charts/StatsLineChart";
import { StatsBarChart } from "../charts/StatsBarChart";
import { chartColor } from "../charts/series";
import { formatLoad, formatNumber, formatShortDate, formatVolume, volumeAxis } from "../format";

const PERIOD_EMPTY = "Pas de séance de cet exo sur cette période";

export function ExerciseDetail({ exerciseId }: { exerciseId: string }) {
  const { allRows, range, dataset } = useStatsView();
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

  if (!exercise || stats.exRows.length === 0) {
    return (
      <div className="space-y-4">
        {back}
        <EmptyState message="Pas encore de données pour cet exo" detail="Fais-le pendant une séance pour suivre ta progression." />
      </div>
    );
  }

  const { sessions, mode, record } = stats;
  return (
    <div className="space-y-3">
      {back}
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
        <LoadProgression sessions={sessions} unit={unit} unilateral={mode === "unilateral"} />
      </StatCard>

      <StatCard title="Records par tranche de reps">
        <RepRangeRecords sessions={sessions} unit={unit} unilateral={mode === "unilateral"} />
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

function KeyFigure({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-1 font-heading text-lg font-extrabold leading-tight">{value}</p>
      {detail && <p className="mt-0.5 text-[10px] text-muted">{detail}</p>}
    </div>
  );
}

function LoadProgression({ sessions, unit, unilateral }: { sessions: ExerciseSession[]; unit: string; unilateral: boolean }) {
  const loaded = sessions.filter((s) => s.load != null);
  const prs = loaded.filter((s) => s.isPr).length;
  const data = loaded.map((s) => ({
    label: formatShortDate(s.day),
    date: formatShortDate(s.day),
    load: s.load,
    reps: s.loadReps,
    sets: s.sets,
    isPr: s.isPr,
  }));
  const first = loaded[0]?.load ?? null;
  const last = loaded[loaded.length - 1]?.load ?? null;
  return (
    <>
      <StatsLineChart
        title={`Charge max par séance${unilateral ? ", meilleur côté" : ""} (${unit})`}
        summary={
          loaded.length === 0
            ? "Aucune charge sur la période."
            : `Charge max de ${formatLoad(first, unit)} à ${formatLoad(last, unit)} sur ${loaded.length} séances, ${prs} record${prs > 1 ? "s" : ""} battu${prs > 1 ? "s" : ""}.`
        }
        data={data}
        xKey="label"
        series={[{ key: "load", label: "Charge max" }]}
        markKey="isPr"
        format={(v) => formatLoad(v, unit)}
        emptyMessage={PERIOD_EMPTY}
        tooltip={(d) => (
          <div className="grid gap-0.5">
            <p className="font-medium text-foreground">{String(d.date)}</p>
            <p>
              Charge <span className="font-mono font-medium tabular-nums text-foreground">{formatLoad(d.load as number, unit)}</span>
              {d.isPr === true && (
                <span className="ml-1 inline-flex items-center gap-0.5 font-semibold text-foreground">
                  <Trophy aria-hidden className="h-3 w-3" /> PR
                </span>
              )}
            </p>
            <p>
              Reps <span className="font-mono tabular-nums text-foreground">{d.reps == null ? "–" : String(d.reps)}</span> · Séries{" "}
              <span className="font-mono tabular-nums text-foreground">{String(d.sets)}</span>
            </p>
          </div>
        )}
      />
      {prs > 0 && (
        <p className="mt-2 flex items-center gap-1.5 text-xs text-muted">
          <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: chartColor(1) }} />
          Point = nouveau record
        </p>
      )}
    </>
  );
}

function RepRangeRecords({ sessions, unit, unilateral }: { sessions: ExerciseSession[]; unit: string; unilateral: boolean }) {
  // Open on the range with the most sessions in the period.
  const [range, setRange] = useState<RepRangeKey>(() => {
    let best: RepRangeKey = "8-12";
    let bestCount = 0;
    for (const r of REP_RANGES) {
      const count = repRangeSeries(sessions, r.key).filter((p) => (unilateral ? p.left ?? p.right : p.bilateral) != null).length;
      if (count > bestCount) [best, bestCount] = [r.key, count];
    }
    return best;
  });
  const points = repRangeSeries(sessions, range).filter((p) => (unilateral ? p.left ?? p.right : p.bilateral) != null);
  const data = points.map((p) => ({ label: formatShortDate(p.day), bilateral: p.bilateral, left: p.left, right: p.right }));
  const series = unilateral
    ? [
        { key: "left", label: "Gauche" },
        { key: "right", label: "Droite" },
      ]
    : [{ key: "bilateral", label: "Meilleure charge" }];
  const label = REP_RANGES.find((r) => r.key === range)!.label;
  const values = points.map((p) => (unilateral ? Math.max(p.left ?? 0, p.right ?? 0) : p.bilateral ?? 0));

  return (
    <>
      <div role="group" aria-label="Tranche de reps" className="mb-3 flex gap-1">
        {REP_RANGES.map((r) => (
          <button
            key={r.key}
            type="button"
            aria-pressed={r.key === range}
            onClick={() => setRange(r.key)}
            className={clsx(
              "flex-1 rounded-sm border py-1 text-xs font-semibold",
              r.key === range ? "border-accent bg-accent-100 text-accent-700" : "border-border text-muted"
            )}
          >
            {r.label}
          </button>
        ))}
      </div>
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
