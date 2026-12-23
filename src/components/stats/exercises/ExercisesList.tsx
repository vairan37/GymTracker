"use client";

import { useMemo, useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import clsx from "clsx";
import {
  EXERCISE_SORTS,
  MUSCLE_GROUPS,
  exerciseSummaries,
  muscleLabel,
  sortExercises,
  type ExerciseSort,
  isExerciseSort,
  type ExerciseSummary,
} from "@/lib/stats";
import { useStatsView } from "../StatsDataProvider";
import { StatsLink } from "../StatsLink";
import { EmptyState } from "../EmptyState";
import { CardioSummary } from "../sessions/CardioSummary";
import { Sparkline } from "../charts/Sparkline";
import { formatLoad, formatPercent } from "../format";

/** Case- and accent-insensitive search key. */
const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function ExercisesList() {
  const { rows, cardioRows, dataset } = useStatsView();
  const bw = dataset.user.bodyWeightKg;
  const unit = dataset.user.units;
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState("");
  const [equipment, setEquipment] = useState("");
  const [sort, setSort] = useState<ExerciseSort>("recent");

  const summaries = useMemo(() => exerciseSummaries(rows, bw), [rows, bw]);
  // Filter choices: only what this period actually has.
  const muscles = MUSCLE_GROUPS.filter((g) => summaries.some((s) => s.muscle === g.slug));
  const equipments = [...new Set(summaries.map((s) => s.equipment))].sort();
  const visible = useMemo(() => {
    const q = normalize(query.trim());
    return sortExercises(
      summaries.filter(
        (s) =>
          (!q || normalize(s.name).includes(q)) &&
          (!muscle || s.muscle === muscle) &&
          (!equipment || s.equipment === equipment)
      ),
      sort
    );
  }, [summaries, query, muscle, equipment, sort]);

  if (dataset.sets.length === 0) return <EmptyState />;
  const cardio = cardioRows.length > 0 && (
    <section className="mt-5">
      <h2 className="text-xs font-heading font-bold uppercase tracking-wide text-muted">Cardio et gainage</h2>
      <div className="mt-1">
        <CardioSummary rows={cardioRows} />
      </div>
    </section>
  );
  if (summaries.length === 0) {
    if (cardio) return <div>{cardio}</div>;
    return <EmptyState message="Aucun exo travaillé sur cette période" detail="Choisis une période plus longue pour voir ton historique." />;
  }

  return (
    <div>
      <div className="space-y-2">
        <label className="relative block">
          <span className="sr-only">Rechercher un exercice</span>
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un exercice…"
            className="w-full rounded-full border border-border bg-surface py-2.5 pl-9 pr-4 text-base"
          />
        </label>
        <div className="grid grid-cols-3 gap-2">
          <FilterSelect label="Muscle" value={muscle} onChange={setMuscle} options={muscles.map((g) => ({ value: g.slug, label: g.label }))} />
          <FilterSelect label="Équipement" value={equipment} onChange={setEquipment} options={equipments.map((e) => ({ value: e, label: e }))} />
          <FilterSelect
            label="Tri"
            value={sort}
            onChange={(v) => {
              if (isExerciseSort(v)) setSort(v);
            }}
            options={EXERCISE_SORTS.map((s) => ({ value: s.key, label: s.label }))}
            required
          />
        </div>
      </div>

      <p className="mt-3 text-xs text-muted" aria-live="polite">
        {visible.length} exercice{visible.length > 1 ? "s" : ""}
      </p>

      {visible.length === 0 ? (
        <div className="mt-2">
          <EmptyState icon={Search} message="Aucun exo ne correspond à ces filtres" />
        </div>
      ) : (
        <ul className="mt-2 space-y-2">
          {visible.map((ex) => (
            <li key={ex.exerciseId}>
              <ExerciseRow exercise={ex} unit={unit} showProgression={sort === "progression"} />
            </li>
          ))}
        </ul>
      )}
      {cardio}
    </div>
  );
}

function ExerciseRow({ exercise: ex, unit, showProgression }: { exercise: ExerciseSummary; unit: string; showProgression: boolean }) {
  const first = ex.trend[0];
  const last = ex.trend[ex.trend.length - 1];
  return (
    <StatsLink
      href={`/stats/exercices/${encodeURIComponent(ex.exerciseId)}`}
      className="flex items-center gap-3 rounded-lg border border-border bg-background p-3 transition-colors active:bg-surface"
    >
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 font-semibold capitalize leading-snug">{ex.name}</p>
        <p className="truncate text-sm text-muted">
          {muscleLabel(ex.muscle)} · {ex.sessions} séance{ex.sessions > 1 ? "s" : ""}
        </p>
      </div>
      <Sparkline
        width={56}
        values={ex.trend}
        label={
          ex.trend.length >= 2
            ? `Charge de ${formatLoad(first, unit)} à ${formatLoad(last, unit)} sur ${ex.trend.length} séances`
            : "Pas encore de tendance"
        }
      />
      <div className="w-16 shrink-0 text-right">
        <p className="font-mono text-sm font-semibold tabular-nums">{formatLoad(ex.lastLoad, unit)}</p>
        {showProgression && ex.progression != null && (
          <p className="font-mono text-xs tabular-nums text-muted">{formatPercent(ex.progression)}</p>
        )}
      </div>
      <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted" />
    </StatsLink>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  /** No "all" choice (the sort always has a value). */
  required?: boolean;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={clsx(
        "w-full min-w-0 truncate rounded-full border bg-surface px-3 py-2 text-sm capitalize",
        value && !required ? "border-accent text-accent-700" : "border-border"
      )}
    >
      {!required && <option value="">{label}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
