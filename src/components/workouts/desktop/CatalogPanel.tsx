"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Plus, Search } from "lucide-react";
import { useDraggable } from "@dnd-kit/core";
import { DeskCard } from "@/components/desktop/DeskCard";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { CustomBadge } from "@/components/exercises/CustomBadge";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { bodyPartLabel } from "@/lib/bodyPartLabels";
import type { ExerciseSummary } from "@/lib/types";
import { MarketplacePickRow, useMarketplaceSearch } from "../MarketplacePick";
import { mergePickerResults } from "@/lib/pickerResults";

export const CATALOG_PREFIX = "catalog:";

type Tab = "catalogue" | "suggest";

/** Fetches `/api/exercises` with these params (debounced), only on desktop and when `enabled`. */
function useExercises(params: Record<string, string>, enabled: boolean) {
  const isDesktop = useIsDesktop();
  const [results, setResults] = useState<ExerciseSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const key = new URLSearchParams(params).toString();
  const active = isDesktop && enabled;

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/exercises?${key}`, { signal: controller.signal });
        setResults((await res.json()).exercises);
      } catch {
        // Aborted or offline: keep the previous results.
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [key, active]);

  return { results, loading };
}

/** The muscles of the catalogue's filter (only on desktop). */
function useTargets() {
  const isDesktop = useIsDesktop();
  const [targets, setTargets] = useState<string[]>([]);
  useEffect(() => {
    if (!isDesktop) return;
    const controller = new AbortController();
    fetch("/api/exercises/targets", { signal: controller.signal })
      .then((res) => res.json())
      .then((data: { targets: string[] }) => setTargets(data.targets))
      .catch(() => {
        // Offline or aborted: only « Tous les muscles ».
      });
    return () => controller.abort();
  }, [isDesktop]);
  return targets;
}

/** How a catalogue exercise looks; `CatalogRow` makes it draggable, the drag overlay shows it as is. */
export function CatalogRowView({
  exercise,
  present,
  onAdd,
  dragProps,
  dragging = false,
  overlay = false,
}: {
  exercise: ExerciseSummary;
  present: boolean;
  onAdd?: (e: ExerciseSummary) => void;
  dragProps?: React.HTMLAttributes<HTMLLIElement> & { ref?: (el: HTMLLIElement | null) => void };
  dragging?: boolean;
  overlay?: boolean;
}) {
  return (
    <li
      {...dragProps}
      className={clsx(
        "flex items-center gap-2.5 rounded-xl bg-surface p-2 text-[13px]",
        present ? "opacity-45" : "cursor-grab touch-none active:cursor-grabbing",
        dragging && "opacity-40",
        overlay && "shadow-lg"
      )}
    >
      <ExerciseImage src={exercise.image} alt="" size={36} className="h-9 w-9 shrink-0 rounded-[9px] bg-panel object-cover" />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-medium">{exercise.name}</span>
          {exercise.isCustom && <CustomBadge market={exercise.fromMarket} />}
        </div>
        <small className="block truncate text-[11px] text-muted">
          {present ? "déjà dans la séance" : `${exercise.target} · ${exercise.equipment}`}
        </small>
      </div>
      {!present && !overlay && (
        <button
          type="button"
          aria-label={`Ajouter ${exercise.name}`}
          onClick={() => onAdd?.(exercise)}
          onPointerDown={(e) => e.stopPropagation()}
          className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground"
        >
          <Plus className="h-4 w-4" />
        </button>
      )}
    </li>
  );
}

/** A catalogue exercise: drag it onto the workout, or press +. Greyed and fixed when already in the workout. */
function CatalogRow({ exercise, present, onAdd }: { exercise: ExerciseSummary; present: boolean; onAdd: (e: ExerciseSummary) => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `${CATALOG_PREFIX}${exercise.id}`,
    data: { exercise },
    disabled: present,
  });
  return (
    <CatalogRowView
      exercise={exercise}
      present={present}
      onAdd={onAdd}
      dragging={isDragging}
      dragProps={present ? undefined : { ref: setNodeRef, ...attributes, ...listeners }}
    />
  );
}

/** The desktop editor's left column: the catalogue, or exercises suggested for chosen muscles. */
export function CatalogPanel({
  presentIds,
  bodyParts,
  onAdd,
}: {
  presentIds: ReadonlySet<string>;
  bodyParts: string[];
  onAdd: (e: ExerciseSummary) => void;
}) {
  const [tab, setTab] = useState<Tab>("catalogue");
  const [q, setQ] = useState("");
  const [target, setTarget] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const targets = useTargets();

  const catalogue = useExercises({ q, limit: "30", ...(target ? { target } : {}) }, tab === "catalogue");
  const suggest = useExercises({ bodyPart: chosen.join(","), limit: "500" }, tab === "suggest" && chosen.length > 0);
  const { results, loading } = tab === "catalogue" ? catalogue : suggest;
  const shown = tab === "suggest" && chosen.length === 0 ? [] : results;
  // The catalogue search also offers marketplace exercises, in the same list.
  const market = useMarketplaceSearch(tab === "catalogue" ? q : "");
  const items = mergePickerResults(shown, market.cards);

  return (
    <DeskCard title="Ajouter" className="max-h-[calc(100dvh-2rem)] overflow-y-auto xl:sticky xl:top-4">
      <div role="tablist" className="mt-2.5 flex rounded-xl bg-surface p-[3px] text-xs font-semibold">
        {(
          [
            ["catalogue", "Catalogue"],
            ["suggest", "Suggérer par muscles"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value)}
            className={clsx("flex-1 rounded-[9px] px-1 py-1.5", tab === value ? "bg-panel text-foreground" : "text-muted")}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "catalogue" ? (
        <div className="mt-2.5 flex flex-col gap-2">
          <label className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2 text-[13px]">
            <Search className="h-4 w-4 shrink-0 text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Chercher un exercice…"
              aria-label="Chercher un exercice"
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
            />
          </label>
          <select
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            aria-label="Muscle"
            className="h-9 rounded-xl bg-surface px-3 text-[13px]"
          >
            <option value="">Tous les muscles</option>
            {targets.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {bodyParts.map((b) => {
            const on = chosen.includes(b);
            return (
              <button
                key={b}
                type="button"
                aria-pressed={on}
                onClick={() => setChosen((c) => (on ? c.filter((x) => x !== b) : [...c, b]))}
                className={clsx(
                  "rounded-pill px-2.5 py-1 text-[11px] font-semibold",
                  on ? "bg-accent text-accent-foreground" : "bg-surface text-muted"
                )}
              >
                {bodyPartLabel(b)}
              </button>
            );
          })}
        </div>
      )}

      {tab === "suggest" && chosen.length === 0 ? (
        <p className="mt-4 text-center text-xs text-muted">Choisis un ou plusieurs muscles</p>
      ) : loading && items.length === 0 ? (
        <p className="mt-4 text-center text-xs text-muted">Chargement…</p>
      ) : items.length === 0 ? (
        <p className="mt-4 text-center text-xs text-muted">Aucun exercice.</p>
      ) : (
        <ul className="mt-2.5 flex flex-col gap-1.5">
          {items.map((item) =>
            item.kind === "market" ? (
              <li key={`market-${item.card.exerciseId}`}>
                <MarketplacePickRow
                  card={item.card}
                  variant="panel"
                  onAdd={(exercise) => {
                    market.drop(item.card.exerciseId);
                    onAdd(exercise);
                  }}
                />
              </li>
            ) : (
              <CatalogRow
                key={item.exercise.id}
                exercise={item.exercise}
                present={presentIds.has(item.exercise.id)}
                onAdd={onAdd}
              />
            )
          )}
        </ul>
      )}
    </DeskCard>
  );
}
