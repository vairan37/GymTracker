"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { Plus, Search } from "lucide-react";
import { useDraggable } from "@dnd-kit/core";
import { DeskCard } from "@/components/desktop/DeskCard";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { CustomBadge } from "@/components/exercises/CustomBadge";
import { useIsDesktop } from "@/lib/useIsDesktop";
import type { ExerciseSummary } from "@/lib/types";
import { MarketplacePickRow, useMarketplaceSearch } from "../MarketplacePick";
import { mergePickerResults, pickerLimit } from "@/lib/pickerResults";
import { NO_FILTERS, pickerFilterParams, type PickerFilters } from "@/lib/pickerFilters";
import { PickerFilterBar } from "../PickerFilterBar";
import { QuickCreateExercise, QuickCreateRow } from "../QuickCreateExercise";

export const CATALOG_PREFIX = "catalog:";

/** Fetches `/api/exercises` with these params (debounced), only on desktop and when `enabled`. */
function useExercises(params: Record<string, string>, enabled: boolean, reload = 0) {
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
  }, [key, active, reload]);

  return { results, loading };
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

/** The desktop editor's left column: one search with zone and equipment filters (catalogue, own and marketplace exercises). */
export function CatalogPanel({
  presentIds,
  onAdd,
}: {
  presentIds: ReadonlySet<string>;
  onAdd: (e: ExerciseSummary) => void;
}) {
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<PickerFilters>(NO_FILTERS);
  const [creating, setCreating] = useState(false);
  // Bumped after a creation, so the new exercise shows in the list.
  const [reload, setReload] = useState(0);

  const { results, loading } = useExercises({ q, limit: String(pickerLimit(q)), ...pickerFilterParams(filters) }, true, reload);
  const market = useMarketplaceSearch(q, filters);
  const items = mergePickerResults(results, market.cards, results.length >= pickerLimit(q));

  return (
    <DeskCard title="Ajouter" className="max-h-[calc(100dvh-2rem)] overflow-y-auto xl:sticky xl:top-4">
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
        <PickerFilterBar layout="desk" value={filters} onChange={setFilters} />
      </div>

      {loading && items.length === 0 ? (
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
      {!(loading && items.length === 0) && (
        <div className="mt-2.5">
          <QuickCreateRow q={q} compact onClick={() => setCreating(true)} />
        </div>
      )}
      {creating && (
        <QuickCreateExercise
          q={q}
          filters={filters}
          layout="dialog"
          onClose={() => setCreating(false)}
          onCreated={(exercise) => {
            setCreating(false);
            setReload((n) => n + 1);
            onAdd(exercise);
          }}
        />
      )}
    </DeskCard>
  );
}
