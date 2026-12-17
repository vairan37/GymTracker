"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ArrowRight, Check, Plus, Search, X } from "lucide-react";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { DeskCard } from "@/components/desktop/DeskCard";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { CustomBadge } from "@/components/exercises/CustomBadge";
import { bodyPartLabel } from "@/lib/bodyPartLabels";
import { EQUIPMENT_GROUPS, equipmentGroupOf } from "@/lib/stats";
import { parisTodayIso } from "@/lib/dates";
import { createCta } from "@/lib/deskSession";
import type { ExerciseSummary } from "@/lib/types";
import { MarketplacePickRow, useMarketplaceSearch } from "../MarketplacePick";
import { mergePickerResults, pickerLimit } from "@/lib/pickerResults";
import { NO_FILTERS, pickerFilterParams, type PickerFilters } from "@/lib/pickerFilters";
import { PickerFilterBar } from "../PickerFilterBar";
import { QuickCreateExercise, QuickCreateRow } from "../QuickCreateExercise";
import type { CreateWorkoutInput, CreateWorkoutResponse } from "@/lib/workoutModel";

const equipmentLabel = (equipment: string) =>
  EQUIPMENT_GROUPS.find((g) => g.key === equipmentGroupOf(equipment))?.label ?? equipment;

/**
 * Desktop /workouts/new: the phone form's fields on the left, and on the
 * right the exercises to pick (one search with zone and equipment filters),
 * all on this one page. Créer makes the workout with the picked exercises,
 * then opens it.
 */
export function NewWorkoutDesk() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [isTemplate, setIsTemplate] = useState(false);
  const [date, setDate] = useState(() => parisTodayIso());
  const [q, setQ] = useState("");
  const [filters, setFilters] = useState<PickerFilters>(NO_FILTERS);
  const [creating, setCreating] = useState(false);
  // Bumped after a creation, so the new exercise shows in the list.
  const [reload, setReload] = useState(0);
  const [results, setResults] = useState<ExerciseSummary[]>([]);
  // Picked exercises, in the order they were clicked; kept across searches and filters.
  const [picked, setPicked] = useState<Map<string, ExerciseSummary>>(new Map());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const query = q.trim();
  const url = `/api/exercises?${new URLSearchParams({
    limit: String(pickerLimit(query)),
    ...(query ? { q: query } : {}),
    ...pickerFilterParams(filters),
  })}`;

  useEffect(() => {
    const ctrl = new AbortController();
    const id = setTimeout(() => {
      fetch(url, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
        .then((data: { exercises: ExerciseSummary[] }) => {
          setResults(data.exercises);
          setError(null);
        })
        .catch((e: unknown) => {
          if (!(e instanceof DOMException && e.name === "AbortError")) setError("Impossible de charger les exercices. Réessaie.");
        });
    }, 200);
    return () => {
      clearTimeout(id);
      ctrl.abort();
    };
  }, [url, reload]);

  // Catalogue, own and marketplace exercises in one list, under the same filters.
  const market = useMarketplaceSearch(q, filters);
  const items = mergePickerResults(results, market.cards, results.length >= pickerLimit(query));

  const cta = createCta({ checkedCount: picked.size, name });

  function togglePick(ex: ExerciseSummary) {
    setPicked((prev) => {
      const next = new Map(prev);
      if (next.has(ex.id)) next.delete(ex.id);
      else next.set(ex.id, ex);
      return next;
    });
  }

  async function post(path: string, body: unknown) {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("failed");
    return res.json();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (cta.disabled || submitting) return;
    setSubmitting(true);
    setError(null);
    let id: string;
    try {
      const body: CreateWorkoutInput = {
        name: name.trim(),
        isTemplate,
        date: isTemplate ? null : new Date(date).toISOString(),
      };
      const { workout }: CreateWorkoutResponse = await post("/api/workouts", body);
      id = workout.id;
    } catch {
      setError("Impossible de créer la séance. Réessaie.");
      setSubmitting(false);
      return;
    }
    // The workout exists now: if adding the exercises fails, open it anyway
    // rather than leave an empty one behind and create another on retry.
    if (picked.size > 0) {
      await post(`/api/workouts/${id}/suggest-exercises`, { exerciseIds: [...picked.keys()] }).catch(() => {});
    }
    router.push(`/workouts/${id}`);
  }

  return (
    <form onSubmit={handleCreate} className="flex h-[calc(100dvh-2rem)] min-h-[640px] flex-col gap-4">
      <DesktopTopBar
        title="Nouvelle séance"
        actions={
          <Link
            href="/workouts"
            className="rounded-xl bg-panel px-4 py-2.5 text-[13px] font-semibold hover:bg-surface"
          >
            Annuler
          </Link>
        }
      />
      <div className="grid min-h-0 flex-1 grid-cols-[380px_minmax(0,1fr)] gap-4 2xl:grid-cols-[420px_minmax(0,1fr)]">
        <DeskCard className="flex min-h-0 flex-col gap-5 overflow-y-auto">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-muted">Nom</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Push A, Leg day..."
              maxLength={100}
              autoFocus
              className="w-full rounded-xl border border-border bg-surface px-3.5 py-3"
            />
          </label>

          <label className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3">
            <input
              type="checkbox"
              checked={isTemplate}
              onChange={(e) => setIsTemplate(e.target.checked)}
              className="h-5 w-5"
            />
            <span className="text-sm font-medium">Template réutilisable</span>
          </label>

          {!isTemplate && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-muted">Date</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5"
              />
            </label>
          )}

          {picked.size > 0 && (
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-muted">Sélection · {picked.size}</span>
              <ul className="flex flex-wrap gap-1.5">
                {[...picked.values()].map((ex) => (
                  <li key={ex.id}>
                    <button
                      type="button"
                      onClick={() => togglePick(ex)}
                      aria-label={`Retirer ${ex.name}`}
                      className="flex max-w-[16rem] items-center gap-1 rounded-full bg-surface py-1 pl-3 pr-2 text-xs font-medium"
                    >
                      <span className="truncate">{ex.name}</span>
                      <X className="h-3 w-3 shrink-0 text-muted" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-500">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={cta.disabled || submitting}
            className="mt-auto flex items-center justify-center gap-2 rounded-2xl bg-accent py-3.5 text-[15px] font-semibold text-accent-foreground disabled:opacity-50"
          >
            {submitting ? "Création..." : cta.label}
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </DeskCard>

        <DeskCard className="flex min-h-0 flex-col gap-3">
          <label className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2.5 text-[13px]">
            <Search className="h-4 w-4 text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Chercher un exercice…"
              aria-label="Chercher un exercice"
              className="min-w-0 flex-1 bg-transparent outline-none"
            />
          </label>
          <PickerFilterBar layout="desk" value={filters} onChange={setFilters} />

          <ul className="-mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1">
            {items.map((item) => {
              if (item.kind === "market") {
                return (
                  <li key={`market-${item.card.exerciseId}`}>
                    <MarketplacePickRow
                      card={item.card}
                      variant="pick"
                      onAdd={(ex) => {
                        market.drop(item.card.exerciseId);
                        if (!picked.has(ex.id)) togglePick(ex);
                      }}
                    />
                  </li>
                );
              }
              const ex = item.exercise;
              const on = picked.has(ex.id);
              return (
                <li key={ex.id}>
                  <button
                    type="button"
                    aria-pressed={on}
                    onClick={() => togglePick(ex)}
                    className={clsx(
                      "flex w-full items-center gap-3 rounded-xl p-2.5 text-left text-[13px]",
                      on ? "bg-accent-100" : "hover:bg-surface"
                    )}
                  >
                    <ExerciseImage
                      src={ex.image}
                      size={52}
                      className="h-[52px] w-[52px] shrink-0 rounded-xl bg-surface object-cover"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate font-semibold">{ex.name}</span>
                        {ex.isCustom && <CustomBadge market={ex.fromMarket} />}
                      </span>
                      <span className="block truncate text-[11px] text-muted">
                        {bodyPartLabel(ex.bodyPart)} · {equipmentLabel(ex.equipment)}
                      </span>
                    </span>
                    {on ? (
                      <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-accent-100 text-accent-700">
                        <Plus className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          <QuickCreateRow q={q} compact onClick={() => setCreating(true)} />
          {creating && (
            <QuickCreateExercise
              q={q}
              filters={filters}
              layout="dialog"
              onClose={() => setCreating(false)}
              onCreated={(exercise) => {
                setCreating(false);
                setReload((n) => n + 1);
                if (!picked.has(exercise.id)) togglePick(exercise);
              }}
            />
          )}
        </DeskCard>
      </div>
    </form>
  );
}
