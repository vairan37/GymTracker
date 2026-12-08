"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { CustomBadge } from "@/components/exercises/CustomBadge";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ChevronLeft, Check, Info } from "lucide-react";
import { bodyPartLabel } from "@/lib/bodyPartLabels";
import { ExerciseDetailSheet } from "./ExerciseDetailSheet";
import type { ExerciseSummary } from "@/lib/types";

export function MuscleSuggestForm({
  workoutId,
  workoutName,
  bodyParts,
}: {
  workoutId: string;
  workoutName: string;
  bodyParts: string[];
}) {
  const router = useRouter();
  const [selectedMuscles, setSelectedMuscles] = useState<string[]>([]);
  const [step, setStep] = useState<"muscles" | "exercises">("muscles");
  const [candidates, setCandidates] = useState<ExerciseSummary[]>([]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detailsFor, setDetailsFor] = useState<ExerciseSummary | null>(null);

  function toggleMuscle(bodyPart: string) {
    setSelectedMuscles((prev) =>
      prev.includes(bodyPart)
        ? prev.filter((b) => b !== bodyPart)
        : [...prev, bodyPart]
    );
  }

  function toggleExercise(id: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleSeeExercises() {
    if (selectedMuscles.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/exercises?bodyPart=${encodeURIComponent(selectedMuscles.join(","))}&limit=500`
      );
      if (!res.ok) throw new Error("failed");
      const data = await res.json();
      setCandidates(data.exercises);
      setChecked(new Set());
      setStep("exercises");
    } catch {
      setError("Impossible de charger les exercices. Réessaie.");
    } finally {
      setLoading(false);
    }
  }

  async function handleAdd() {
    if (checked.size === 0) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/workouts/${workoutId}/suggest-exercises`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exerciseIds: [...checked] }),
      });
      if (!res.ok) throw new Error("failed");
      router.push(`/workouts/${workoutId}`);
    } catch {
      setError("Impossible d'ajouter les exercices. Réessaie.");
      setBusy(false);
    }
  }

  const filteredCandidates = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return candidates;
    return candidates.filter((ex) => ex.name.toLowerCase().includes(query));
  }, [candidates, q]);

  if (step === "muscles") {
    return (
      <div className="mx-auto max-w-lg px-4 pb-8 lg:mt-4 lg:max-w-2xl lg:rounded-[18px] lg:bg-panel lg:px-[18px] lg:pb-[18px]">
        <h1 className="pt-4 text-xl font-heading font-bold">{workoutName}</h1>
        <p className="mt-1 text-sm text-muted">
          Choisis les muscles à travailler, tu verras ensuite tous les
          exercices correspondants pour sélectionner ceux que tu veux.
        </p>

        <div className="mt-5 flex flex-wrap gap-2">
          {bodyParts.map((bp) => {
            const active = selectedMuscles.includes(bp);
            return (
              <button
                key={bp}
                type="button"
                onClick={() => toggleMuscle(bp)}
                className={clsx(
                  "rounded-full border px-4 py-2.5 text-sm font-medium",
                  active
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border bg-surface"
                )}
              >
                {bodyPartLabel(bp)}
              </button>
            );
          })}
        </div>

        {error && <p className="mt-3 text-sm text-red-500">{error}</p>}

        <button
          onClick={handleSeeExercises}
          disabled={selectedMuscles.length === 0 || loading}
          className="mt-6 w-full rounded-full bg-accent py-3 font-medium text-accent-foreground disabled:opacity-50"
        >
          {loading ? "Chargement..." : "Voir les exercices"}
        </button>

        <Link
          href={`/workouts/${workoutId}`}
          className="mt-3 block text-center text-sm text-muted"
        >
          Passer, je choisirai moi-même
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 pb-28 lg:mt-4 lg:max-w-2xl lg:rounded-[18px] lg:bg-panel lg:px-[18px]">
      <div className="flex items-center justify-between pt-4">
        <button
          onClick={() => setStep("muscles")}
          className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted"
        >
          <ChevronLeft className="h-4 w-4" /> Muscles
        </button>
        <p className="text-sm text-muted">
          {selectedMuscles.map(bodyPartLabel).join(", ")}
        </p>
      </div>

      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Filtrer par nom..."
        className="mt-3 w-full rounded-full border border-border bg-surface px-4 py-2.5"
      />

      <ul className="mt-3 space-y-2">
        {filteredCandidates.map((exercise) => {
          const isChecked = checked.has(exercise.id);
          return (
            <li
              key={exercise.id}
              className={clsx(
                "flex items-center gap-2 rounded-xl border p-3",
                isChecked ? "border-accent bg-accent/10" : "border-border bg-surface"
              )}
            >
              <button
                type="button"
                onClick={() => toggleExercise(exercise.id)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left active:scale-[0.98] transition-transform"
              >
                <span
                  className={clsx(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs",
                    isChecked
                      ? "border-accent bg-accent text-accent-foreground"
                      : "border-border"
                  )}
                >
                  {isChecked && <Check className="h-3.5 w-3.5" />}
                </span>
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
                type="button"
                aria-label={`Voir le détail de ${exercise.name}`}
                onClick={() => setDetailsFor(exercise)}
                className="shrink-0 rounded-full border border-border px-3 py-2 text-sm text-muted"
              >
                <Info className="h-4 w-4" />
              </button>
            </li>
          );
        })}
        {filteredCandidates.length === 0 && (
          <p className="py-6 text-center text-muted">Aucun exercice ne correspond.</p>
        )}
      </ul>

      {error && <p className="mt-3 text-sm text-red-500">{error}</p>}

      <div className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-0 right-0 z-30 mx-auto max-w-lg px-4 lg:bottom-4 lg:left-[calc(14rem+2rem)] lg:right-4 lg:max-w-2xl">
        <button
          onClick={handleAdd}
          disabled={checked.size === 0 || busy}
          className="w-full rounded-full bg-accent py-3 font-medium text-accent-foreground shadow-lg disabled:opacity-50"
        >
          {busy
            ? "Ajout..."
            : `Ajouter ${checked.size ? `(${checked.size})` : ""}`}
        </button>
      </div>

      {detailsFor && (
        <ExerciseDetailSheet
          exercise={detailsFor}
          actionLabel={checked.has(detailsFor.id) ? "Retirer de la sélection" : "Sélectionner"}
          onAction={() => {
            toggleExercise(detailsFor.id);
            setDetailsFor(null);
          }}
          onClose={() => setDetailsFor(null)}
        />
      )}
    </div>
  );
}
