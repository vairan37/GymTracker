"use client";

import { useEffect, useState } from "react";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { CustomBadge } from "@/components/exercises/CustomBadge";
import { Info } from "lucide-react";
import { ExerciseDetailSheet } from "./ExerciseDetailSheet";
import { MarketplacePickRow, useMarketplaceSearch } from "./MarketplacePick";
import { mergePickerResults } from "@/lib/pickerResults";
import type { ExerciseSummary } from "@/lib/types";

export function ExercisePicker({
  onAdd,
  onClose,
  title,
  defaultTarget,
  excludeIds,
  actionLabel = "Ajouter cet exercice",
}: {
  onAdd: (exercise: ExerciseSummary) => void;
  onClose: () => void;
  /** Shown above the results, e.g. "Remplacer : squat". */
  title?: string;
  /**
   * Filter on this target muscle by default (search included), with a select
   * to pick another muscle or all of them. No filter at all when absent.
   */
  defaultTarget?: string;
  /** Exercises not to offer (already in the session). */
  excludeIds?: readonly string[];
  actionLabel?: string;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ExerciseSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [detailsFor, setDetailsFor] = useState<ExerciseSummary | null>(null);
  const [target, setTarget] = useState(defaultTarget ?? "");
  const [targets, setTargets] = useState<string[]>([]);

  // Muscle list for the filter, only when there is one.
  useEffect(() => {
    if (defaultTarget == null) return;
    const controller = new AbortController();
    fetch("/api/exercises/targets", { signal: controller.signal })
      .then((res) => res.json())
      .then((data: { targets: string[] }) => setTargets(data.targets))
      .catch(() => {
        // Offline or aborted: the select keeps the default muscle and "all".
      });
    return () => controller.abort();
  }, [defaultTarget]);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ q, limit: "30" });
        if (target) params.set("target", target);
        const res = await fetch(`/api/exercises?${params}`, { signal: controller.signal });
        const data = await res.json();
        setResults(data.exercises);
      } catch {
        // aborted or offline — keep previous results
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [q, target]);

  const shown = excludeIds ? results.filter((e) => !excludeIds.includes(e.id)) : results;
  // Catalogue, own and marketplace exercises in one list (the muscle filter is the catalogue's).
  const market = useMarketplaceSearch(q);
  const items = mergePickerResults(shown, market.cards);
  const muscleOptions = defaultTarget && !targets.includes(defaultTarget) ? [defaultTarget, ...targets] : targets;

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
        {title && <p className="mb-1 truncate font-semibold">{title}</p>}
        {defaultTarget != null && (
          <label className="mb-3 flex items-center gap-2 text-sm text-muted">
            Muscle
            <select
              value={target}
              onChange={(e) => {
                setTarget(e.target.value);
                setLoading(true);
              }}
              className="min-w-0 rounded-full border border-border bg-surface px-3 py-1.5 text-sm text-foreground"
            >
              <option value="">Tous les muscles</option>
              {muscleOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>
        )}
        {loading && results.length === 0 && (
          <p className="text-center text-muted">Chargement...</p>
        )}
        {!loading && items.length === 0 && (
          <p className="text-center text-sm text-muted">
            Aucun exercice{target ? " pour ce muscle" : ""}.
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
              <ExerciseRow key={item.exercise.id} exercise={item.exercise} onAdd={onAdd} onDetails={setDetailsFor} />
            )
          )}
        </ul>
      </div>

      {detailsFor && (
        <ExerciseDetailSheet
          exercise={detailsFor}
          actionLabel={actionLabel}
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
  onAdd,
  onDetails,
}: {
  exercise: ExerciseSummary;
  onAdd: (exercise: ExerciseSummary) => void;
  onDetails: (exercise: ExerciseSummary) => void;
}) {
  return (
    <li
      className="flex items-center gap-2 rounded-xl border border-border bg-surface p-3"
    >
      <button
        onClick={() => onAdd(exercise)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left active:scale-[0.98] transition-transform"
      >
        <ExerciseImage src={exercise.image} alt="" size={48} className="h-12 w-12 shrink-0 rounded-lg object-cover bg-background" />
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-1.5">
            <p className="truncate font-medium">{exercise.name}</p>
            {exercise.isCustom && <CustomBadge market={exercise.fromMarket} />}
          </div>
          <p className="truncate text-sm text-muted">
            {exercise.target} · {exercise.equipment}
          </p>
        </div>
      </button>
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
