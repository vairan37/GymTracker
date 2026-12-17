"use client";

import { useEffect, useState } from "react";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { CustomBadge } from "@/components/exercises/CustomBadge";
import { ExerciseNoteSection } from "@/components/exercises/ExerciseNote";
import { ArrowLeft, Target, Dumbbell } from "lucide-react";
import type { ExerciseDetail, ExerciseSummary } from "@/lib/types";
import { useBackClose } from "@/lib/useBackClose";

export function ExerciseDetailSheet({
  exercise,
  actionLabel,
  onAction,
  onClose,
}: {
  exercise: ExerciseSummary;
  /** Label for the primary action button (e.g. "Ajouter cet exercice", "Sélectionner"). Omitted: read-only sheet, no footer. */
  actionLabel?: string;
  onAction?: () => void;
  onClose: () => void;
}) {
  useBackClose(true, onClose);
  const [detail, setDetail] = useState<ExerciseDetail | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/exercises/${exercise.id}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => setDetail(data.exercise))
      // The cleanup's abort (unmount, or Strict Mode's double effect in dev)
      // is not a load failure.
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [exercise.id]);

  const secondaryMuscles = detail?.secondaryMuscles ?? [];
  const steps = detail?.instructionStepsFr ?? [];

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-background">
      <div className="flex items-center gap-2 border-b border-border p-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <button
          onClick={onClose}
          className="flex shrink-0 items-center gap-1 rounded-full border border-border px-3 py-2 text-sm text-muted"
        >
          <ArrowLeft className="h-4 w-4" /> Retour
        </button>
      </div>

      <div className={`flex-1 overflow-y-auto px-4 pt-3 ${actionLabel ? "pb-24" : "pb-[calc(env(safe-area-inset-bottom)+1.5rem)]"}`}>
        {!detail && !failed && (
          <p className="mt-6 text-center text-muted">Chargement...</p>
        )}
        {failed && (
          <p className="mt-6 text-center text-muted">Impossible de charger le détail.</p>
        )}

        {detail && (
          <>
            <ExerciseImage
              src={detail.gifUrl}
              alt={detail.name}
              size={360}
              className="mx-auto aspect-square w-full max-w-80 rounded-2xl object-cover"
            />

            <h1 className="mt-4 flex items-center gap-2 text-xl font-heading font-bold">
              {detail.name}
              {detail.isCustom && <CustomBadge market={detail.fromMarket} />}
            </h1>

            <div className="mt-2 flex flex-wrap gap-2 text-sm">
              <span className="flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1 capitalize">
                <Target className="h-4 w-4" /> {detail.target}
              </span>
              <span className="flex items-center gap-1 rounded-full border border-border bg-surface px-3 py-1 capitalize">
                <Dumbbell className="h-4 w-4" /> {detail.equipment}
              </span>
              <span className="rounded-full border border-border bg-surface px-3 py-1 capitalize">
                {detail.bodyPart}
              </span>
            </div>

            {secondaryMuscles.length > 0 && (
              <p className="mt-3 text-sm text-muted">
                Muscles secondaires : {secondaryMuscles.join(", ")}
              </p>
            )}

            <ExerciseNoteSection exerciseId={exercise.id} className="mt-4" />

            {steps.length > 0 && (
              <div className="mt-5">
                <h2 className="font-medium">Instructions</h2>
                <ol className="mt-2 space-y-2">
                  {steps.map((step, i) => (
                    <li key={i} className="flex gap-3 text-sm">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground text-xs font-semibold">
                        {i + 1}
                      </span>
                      <span className="pt-0.5">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <p className="mt-6 text-xs text-muted">{detail.attribution}</p>
          </>
        )}
      </div>

      {actionLabel && onAction && (
      <div className="fixed bottom-0 left-0 right-0 z-[70] border-t border-border bg-surface p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <button
          onClick={onAction}
          className="w-full rounded-full bg-accent py-3.5 font-medium text-accent-foreground active:scale-[0.98] transition-transform"
        >
          {actionLabel}
        </button>
      </div>
      )}
    </div>
  );
}
