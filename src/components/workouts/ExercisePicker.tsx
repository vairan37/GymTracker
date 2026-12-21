"use client";

import { useEffect, useState } from "react";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { CustomBadge } from "@/components/exercises/CustomBadge";
import { Check, Info } from "lucide-react";
import { PickerFilterBar } from "./PickerFilterBar";
import { QuickCreateExercise, QuickCreateRow } from "./QuickCreateExercise";
import { NO_FILTERS, parsePickerFilters, pickerFilterParams, type PickerFilters } from "@/lib/pickerFilters";
import type { MuscleZone } from "@/lib/stats";
import { ExerciseDetailSheet } from "./ExerciseDetailSheet";
import { MarketplacePickRow, useMarketplaceSearch } from "./MarketplacePick";
import { mergePickerResults, pickerLimit } from "@/lib/pickerResults";
import type { ExerciseSummary } from "@/lib/types";
import { useBackClose } from "@/lib/useBackClose";
import { isEffectivelyOffline } from "@/lib/offline/network";
import { searchLocalCatalog } from "@/lib/offline/catalog";

export function ExercisePicker({
  onAdd,
  onClose,
  title,
  defaultZone,
  excludeIds,
  addedIds,
  actionLabel = "Ajouter cet exercice",
}: {
  onAdd: (exercise: ExerciseSummary) => void;
  onClose: () => void;
  /** Shown above the results, e.g. "Remplacer : squat". */
  title?: string;
  /** Zone filter on at opening (the replaced exercise's), the user can lift it. */
  defaultZone?: MuscleZone;
  /** Exercises not to offer at all. */
  excludeIds?: readonly string[];
  /** Exercises already in the workout: still listed, with a ✓, not addable again. */
  addedIds?: readonly string[];
  actionLabel?: string;
}) {
  useBackClose(true, onClose);
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<PickerFilters>(() => ({
    ...NO_FILTERS,
    zones: defaultZone ? [defaultZone] : [],
  }));
  const [results, setResults] = useState<ExerciseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailsFor, setDetailsFor] = useState<ExerciseSummary | null>(null);
  const [creating, setCreating] = useState(false);
  // No network: the catalogue kept on the device, no marketplace, no quick creation.
  const [offline, setOffline] = useState(false);
  // Bumped after a creation, so the new exercise shows in the list.
  const [reload, setReload] = useState(0);
  const filterKey = new URLSearchParams(pickerFilterParams(filters)).toString();

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      const searchOnDevice = async () => {
        const local = await searchLocalCatalog(q, parsePickerFilters(new URLSearchParams(filterKey)), pickerLimit(q));
        if (controller.signal.aborted) return;
        setResults(local);
        setOffline(true);
      };
      try {
        if (isEffectivelyOffline()) {
          await searchOnDevice();
          return;
        }
        const params = new URLSearchParams({ q, limit: String(pickerLimit(q)), ...Object.fromEntries(new URLSearchParams(filterKey)) });
        const res = await fetch(`/api/exercises?${params}`, { signal: controller.signal });
        if (!res.ok) throw new Error(`exercises ${res.status}`);
        const data = await res.json();
        setResults(data.exercises);
        setOffline(false);
      } catch {
        // The request failed (offline, server down), unless it was aborted: search on the device.
        if (!controller.signal.aborted) await searchOnDevice().catch(() => {});
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [q, filterKey, reload]);

  const shown = excludeIds ? results.filter((e) => !excludeIds.includes(e.id)) : results;
  // Catalogue, own and marketplace exercises in one list, under the same filters.
  const market = useMarketplaceSearch(offline ? "" : q, offline ? NO_FILTERS : filters);
  const items = mergePickerResults(shown, offline ? [] : market.cards, results.length >= pickerLimit(q));

  return (
    <div className="fixed inset-0 z-[56] flex flex-col bg-background">
      <div className="flex items-center gap-2 border-b border-border p-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setLoading(true);
          }}
          placeholder="Chercher un exercice..."
          className="min-w-0 flex-1 rounded-full border border-border bg-surface px-4 py-2.5"
        />
        <button
          onClick={onClose}
          className="shrink-0 rounded-full border border-border px-3 py-2 text-sm"
        >
          Fermer
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        {title && <p className="mb-2 truncate font-semibold">{title}</p>}
        {offline && <p className="mb-2 text-xs text-muted">Hors ligne : catalogue local</p>}
        <div className="mb-3">
          <PickerFilterBar
            layout="phone"
            value={filters}
            onChange={(next) => {
              setFilters(next);
              setLoading(true);
            }}
          />
        </div>
        {loading && results.length === 0 && (
          <p className="text-center text-muted">Chargement...</p>
        )}
        {!loading && items.length === 0 && (
          <p className="mb-3 text-center text-sm text-muted">
            Aucun exercice.
          </p>
        )}
        <ul className="space-y-2">
          {items.map((item) =>
            item.kind === "market" ? (
              <li key={`market-${item.card.exerciseId}`}>
                <MarketplacePickRow
                  card={item.card}
                  variant="phone"
                  onAdd={(exercise) => {
                    market.drop(item.card.exerciseId);
                    onAdd(exercise);
                  }}
                />
              </li>
            ) : (
              <ExerciseRow
                key={item.exercise.id}
                exercise={item.exercise}
                added={addedIds?.includes(item.exercise.id) ?? false}
                onAdd={onAdd}
                onDetails={setDetailsFor}
              />
            )
          )}
        </ul>
        {!loading && !offline && (
          <div className="mt-3">
            <QuickCreateRow q={q} onClick={() => setCreating(true)} />
          </div>
        )}
      </div>

      {creating && (
        <QuickCreateExercise
          q={q}
          filters={filters}
          layout="screen"
          onClose={() => setCreating(false)}
          onCreated={(exercise) => {
            setCreating(false);
            setReload((n) => n + 1);
            onAdd(exercise);
          }}
        />
      )}

      {detailsFor && (
        <ExerciseDetailSheet
          exercise={detailsFor}
          actionLabel={addedIds?.includes(detailsFor.id) ? undefined : actionLabel}
          onAction={() => {
            onAdd(detailsFor);
            setDetailsFor(null);
          }}
          onClose={() => setDetailsFor(null)}
        />
      )}
    </div>
  );
}

/** A library exercise (catalogue or the user's own): tap to add, « i » for its details. */
function ExerciseRow({
  exercise,
  added,
  onAdd,
  onDetails,
}: {
  exercise: ExerciseSummary;
  added: boolean;
  onAdd: (exercise: ExerciseSummary) => void;
  onDetails: (exercise: ExerciseSummary) => void;
}) {
  return (
    <li
      className="flex items-center gap-2 rounded-xl border border-border bg-surface p-3"
    >
      <button
        onClick={() => onAdd(exercise)}
        disabled={added}
        className="flex min-w-0 flex-1 items-center gap-3 text-left active:scale-[0.98] transition-transform disabled:active:scale-100"
      >
        <ExerciseImage src={exercise.image} alt="" size={48} className="h-12 w-12 shrink-0 rounded-lg object-cover bg-background" />
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <p className="truncate font-medium">{exercise.name}</p>
            {exercise.isCustom && <CustomBadge market={exercise.fromMarket} />}
          </div>
          <p className="truncate text-sm text-muted">
            {added ? "Dans la séance" : `${exercise.target} · ${exercise.equipment}`}
          </p>
        </div>
      </button>
      {added && <Check aria-label="Dans la séance" className="h-5 w-5 shrink-0 text-accent" />}
      <button
        aria-label={`Voir le détail de ${exercise.name}`}
        onClick={() => onDetails(exercise)}
        className="shrink-0 rounded-full border border-border px-3 py-2 text-sm text-muted"
      >
        <Info className="h-4 w-4" />
      </button>
    </li>
  );
}
