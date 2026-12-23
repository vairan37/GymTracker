"use client";

import { useMemo } from "react";
import { Search } from "lucide-react";
import clsx from "clsx";
import { DeskCard } from "@/components/desktop/DeskCard";
import {
  MUSCLE_GROUPS,
  exerciseSummaries,
  keepSelectedOption,
  isMuscleSlug,
  muscleLabel,
  sortExerciseTable,
  type ExerciseSummary,
  type ExerciseTableSort,
} from "@/lib/stats";
import { useStatsView } from "../StatsDataProvider";
import { StatsLink } from "../StatsLink";
import { EmptyState } from "../EmptyState";
import { ExerciseDetail } from "../exercises/ExerciseDetail";
import { CardioSummary } from "../sessions/CardioSummary";
import { formatLoad, formatPercent } from "../format";
import { useExerciseTableState } from "./ExerciseTableState";

/** Case- and accent-insensitive search key (same as the mobile list). */
const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

const COLUMNS: { key: ExerciseTableSort["key"]; label: string; numeric?: boolean }[] = [
  { key: "name", label: "Exercice" },
  { key: "muscle", label: "Muscle" },
  { key: "sessions", label: "Séances", numeric: true },
  { key: "load", label: "Charge", numeric: true },
  { key: "progression", label: "Progr.", numeric: true },
];

/** Desktop Exercices: sortable table on the left, the selected exercise's sheet on the right. */
export function ExercisesDesk({ selectedId }: { selectedId?: string }) {
  const { rows, cardioRows, dataset } = useStatsView();
  const bw = dataset.user.bodyWeightKg;
  const unit = dataset.user.units;
  const { query, setQuery, muscle, setMuscle, equipment, setEquipment, sort, setSort } = useExerciseTableState();

  const summaries = useMemo(() => exerciseSummaries(rows, bw), [rows, bw]);
  const muscles = MUSCLE_GROUPS.filter((g) => summaries.some((s) => s.muscle === g.slug));
  const equipments = [...new Set(summaries.map((s) => s.equipment))].sort();
  const visible = useMemo(() => {
    const q = normalize(query.trim());
    return sortExerciseTable(
      summaries.filter(
        (s) => (!q || normalize(s.name).includes(q)) && (!muscle || s.muscle === muscle) && (!equipment || s.equipment === equipment)
      ),
      sort
    );
  }, [summaries, query, muscle, equipment, sort]);

  if (dataset.sets.length === 0) return <EmptyState />;
  const shownId = selectedId ?? visible[0]?.exerciseId ?? cardioRows[cardioRows.length - 1]?.exerciseId;

  return (
    <div className="grid grid-cols-12 items-start gap-4">
      <DeskCard title="Exercices" aside={`${summaries.length} pratiqué${summaries.length > 1 ? "s" : ""}`} className="col-span-6 xl:col-span-7">
        {summaries.length === 0 ? (
          <div className="mt-4">
            <EmptyState message="Aucun exo travaillé sur cette période" detail="Choisis une période plus longue pour voir ton historique." />
          </div>
        ) : (
          <>
            <div className="mt-3.5 flex flex-wrap gap-2">
              <label className="relative min-w-0 basis-full xl:basis-0 xl:flex-1">
                <span className="sr-only">Rechercher un exercice</span>
                <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Rechercher un exercice…"
                  className="w-full rounded-full bg-surface py-2 pl-9 pr-4 text-sm"
                />
              </label>
              <Filter
                label="Muscle"
                value={muscle}
                onChange={setMuscle}
                options={keepSelectedOption(
                  muscles.map((g) => ({ value: g.slug, label: g.label })),
                  muscle,
                  (v) => `${isMuscleSlug(v) ? muscleLabel(v) : v} (aucun)`
                )}
              />
              <Filter
                label="Équipement"
                value={equipment}
                onChange={setEquipment}
                options={keepSelectedOption(equipments.map((e) => ({ value: e, label: e })), equipment, (v) => `${v} (aucun)`)}
              />
            </div>
            {visible.length === 0 ? (
              <div className="mt-4">
                <EmptyState icon={Search} message="Aucun exo ne correspond à ces filtres" />
              </div>
            ) : (
              <table className="mt-3 w-full text-sm">
                <thead>
                  <tr className="text-[11px] text-muted">
                    {COLUMNS.map((c) => (
                      <th
                        key={c.key}
                        aria-sort={sort.key === c.key ? (sort.desc ? "descending" : "ascending") : undefined}
                        className={clsx("py-2 font-medium", c.numeric ? "text-right" : "text-left", c.key === "name" && "w-[42%] pl-2", c.numeric && "pl-3", c.key === "muscle" && "max-xl:hidden")}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSort(sort.key === c.key ? { key: c.key, desc: !sort.desc } : { key: c.key, desc: c.numeric === true })
                          }
                          className={clsx("inline-flex items-center gap-1", sort.key === c.key && "text-foreground")}
                        >
                          {c.label}
                          {sort.key === c.key && <span aria-hidden>{sort.desc ? "▾" : "▴"}</span>}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((ex) => (
                    <Row key={ex.exerciseId} exercise={ex} unit={unit} selected={ex.exerciseId === shownId} />
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
        {cardioRows.length > 0 && (
          <section className="mt-5 border-t border-border pt-4">
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">Cardio et gainage</h3>
            <div className="mt-1">
              <CardioSummary rows={cardioRows} />
            </div>
          </section>
        )}
      </DeskCard>
      <DeskCard className="sticky top-4 col-span-6 max-h-[calc(100dvh-2rem)] overflow-y-auto xl:col-span-5">
        {shownId ? <ExerciseDetail exerciseId={shownId} embedded /> : <EmptyState message="Choisis un exercice" />}
      </DeskCard>
    </div>
  );
}

function Row({ exercise: ex, unit, selected }: { exercise: ExerciseSummary; unit: string; selected: boolean }) {
  const href = `/stats/exercices/${encodeURIComponent(ex.exerciseId)}`;
  const load = ex.lastLoad == null && ex.equipment === "body weight" ? "PDC" : formatLoad(ex.lastLoad, unit);
  // The whole row is clickable; the name cell carries the real link (keyboard, middle click).
  return (
    <tr aria-current={selected ? "true" : undefined} className={clsx("relative border-t border-border hover:bg-surface", selected && "bg-surface")}>
      <td className="max-w-0 py-2.5 pl-2">
        <StatsLink href={href} scroll={false} className="block truncate font-semibold capitalize after:absolute after:inset-0">
          {ex.name}
        </StatsLink>
      </td>
      <td className="whitespace-nowrap py-2.5 text-muted max-xl:hidden">{muscleLabel(ex.muscle)}</td>
      <td className="py-2.5 pl-3 text-right tabular-nums">{ex.sessions}</td>
      <td className="whitespace-nowrap py-2.5 pl-3 text-right font-mono tabular-nums">{load}</td>
      <td className="whitespace-nowrap py-2.5 pl-3 pr-2 text-right font-mono tabular-nums text-muted">
        {ex.progression == null ? "–" : formatPercent(ex.progression)}
      </td>
    </tr>
  );
}

function Filter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label>
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 rounded-full bg-surface px-3 text-sm capitalize"
      >
        <option value="">{label}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
