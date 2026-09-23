"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { Check, Clock, X } from "lucide-react";
import clsx from "clsx";
import { useLiveQuery } from "dexie-react-hooks";
import { localDb } from "@/lib/offline/db";
import { logSet, updateSet, deleteSet } from "@/lib/offline/sync";
import { Stepper } from "@/components/ui/Stepper";
import { useToast } from "@/components/system/ToastProvider";
import type { WorkoutExerciseItem } from "@/components/workouts/WorkoutEditor";

export type FooterSecondary = { label: string; onClick: () => void; primary?: boolean };

export function SetLogger({
  workoutId,
  item,
  footerSecondary,
  userBodyWeightKg,
  userWeightStepKg,
}: {
  workoutId: string;
  item: WorkoutExerciseItem;
  footerSecondary?: FooterSecondary;
  userBodyWeightKg: number | null;
  userWeightStepKg: number;
}) {
  const sets = useLiveQuery(
    () =>
      localDb.setLogs
        .where("workoutExerciseId")
        .equals(item.id)
        .sortBy("setNumber"),
    [item.id]
  );

  const lastSet = sets && sets.length > 0 ? sets[sets.length - 1] : null;
  const isBodyweight = item.exercise.equipment?.toLowerCase() === "body weight";
  const hasBodyWeight = isBodyweight && userBodyWeightKg != null;
  // Bodyweight exercise, but we don't know the user's weight: weight stays
  // optional, collapsed behind a toggle instead of forcing a number.
  const needsToggle = isBodyweight && !hasBodyWeight;

  const [reps, setReps] = useState(lastSet?.reps ?? 8);
  const [weight, setWeight] = useState(lastSet?.weight ?? (hasBodyWeight ? userBodyWeightKg : isBodyweight ? 0 : 20));
  const [rpe, setRpe] = useState(lastSet?.rpe ?? 8);
  const [addWeight, setAddWeight] = useState(!needsToggle || (lastSet?.weight ?? 0) > 0);
  const [savedLastId, setSavedLastId] = useState<string | null>(null);
  const showToast = useToast();

  // Keep the quick-entry defaults following the last logged set so each new
  // set starts from where the previous one left off (rarely needs edits).
  const lastSetId = lastSet?.clientId ?? null;
  const prefillKey = useMemo(() => lastSetId, [lastSetId]);
  if (prefillKey !== savedLastId && lastSet) {
    setReps(lastSet.reps ?? reps);
    setWeight(lastSet.weight ?? weight);
    setRpe(lastSet.rpe ?? rpe);
    setAddWeight(!needsToggle || (lastSet.weight ?? 0) > 0);
    setSavedLastId(prefillKey);
  }

  async function handleLogSet() {
    await logSet({
      workoutId,
      workoutExerciseId: item.id,
      setNumber: (sets?.length ?? 0) + 1,
      reps,
      weight: needsToggle && !addWeight ? null : weight,
      rpe,
      note: null,
    });
    showToast("Série enregistrée");
  }

  const done = sets?.length ?? 0;
  const target = item.plannedSets;
  const slots = Math.max(target, done);

  return (
    <div>
      <div className="flex items-center gap-3 pt-1">
        <Image
          src={item.exercise.image}
          alt=""
          width={48}
          height={48}
          unoptimized
          className="h-12 w-12 shrink-0 rounded-lg object-cover bg-surface"
        />
        <div className="min-w-0">
          <p className="truncate font-semibold">{item.exercise.name}</p>
          <p className="text-sm text-muted">
            {done}/{target} série{target > 1 ? "s" : ""}
          </p>
        </div>
      </div>

      <ul className="mt-3 space-y-1.5">
        {Array.from({ length: slots }, (_, i) => {
          const s = sets?.[i];
          if (s) {
            return (
              <li
                key={s.clientId}
                className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2 text-sm"
              >
                <span>
                  Série {s.setNumber} — {s.weight ?? "–"} kg × {s.reps ?? "–"} reps
                  {s.rpe != null && <> · RPE {s.rpe}</>}
                </span>
                <span className="flex items-center gap-2">
                  {s.syncedAt ? (
                    <Check className="h-3.5 w-3.5 text-muted" />
                  ) : (
                    <Clock
                      className="h-3.5 w-3.5 text-accent"
                      aria-label="En attente de synchronisation"
                    />
                  )}
                  <button
                    aria-label="Supprimer la série"
                    onClick={() => deleteSet(s.clientId)}
                    className="text-muted"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </span>
              </li>
            );
          }
          return (
            <li
              key={`upcoming-${i}`}
              className="rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted"
            >
              Série {i + 1} — à venir
            </li>
          );
        })}
      </ul>

      {sets && sets.length > 0 && (
        <EditLastSet clientId={sets[sets.length - 1].clientId} step={userWeightStepKg} />
      )}

      <div className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-0 right-0 z-30 mx-auto max-w-lg px-4">
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-lg">
          <div className="grid grid-cols-2 gap-2">
            <Stepper label="Reps" value={reps} onChange={setReps} step={1} />
            {needsToggle && !addWeight ? (
              <div className="w-full min-w-0 flex-1">
                <p className="text-center text-xs font-medium text-muted">Poids</p>
                <button
                  type="button"
                  onClick={() => setAddWeight(true)}
                  className="mt-1 w-full rounded-lg border border-dashed border-border py-2 text-sm text-muted active:bg-border"
                >
                  + Ajouter du lest
                </button>
              </div>
            ) : (
              <Stepper
                label={isBodyweight ? "Poids total" : "Poids"}
                value={weight}
                onChange={(v) => {
                  setWeight(v);
                  // Back to 0 lest: collapse to the optional "+ Ajouter du lest" state.
                  if (needsToggle && v <= 0) setAddWeight(false);
                }}
                step={userWeightStepKg}
                unit="kg"
              />
            )}
          </div>
          <div className="mt-2">
            <Stepper label="RPE (difficulté)" value={rpe} onChange={setRpe} step={0.5} min={1} max={10} />
          </div>
          <div className="mt-4 flex gap-2">
            <button
              onClick={handleLogSet}
              className="flex-1 rounded-full bg-accent py-4 text-lg font-semibold text-accent-foreground active:scale-[0.98] transition-transform"
            >
              Valider la série {done + 1}
            </button>
            {footerSecondary && (
              <button
                onClick={footerSecondary.onClick}
                className={clsx(
                  "flex-1 rounded-full py-4 text-lg font-semibold active:scale-[0.98] transition-transform",
                  footerSecondary.primary
                    ? "bg-accent text-accent-foreground"
                    : "bg-accent-100 text-accent-700"
                )}
              >
                {footerSecondary.label}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function EditLastSet({ clientId, step }: { clientId: string; step: number }) {
  const set = useLiveQuery(() => localDb.setLogs.get(clientId), [clientId]);
  if (!set) return null;

  return (
    <details className="mt-3 text-sm text-muted">
      <summary>Corriger la dernière série</summary>
      <div className="mt-2 flex gap-2">
        <Stepper
          label="Reps"
          value={set.reps ?? 0}
          onChange={(v) => updateSet(clientId, { reps: v })}
          step={1}
        />
        <Stepper
          label="Poids"
          value={set.weight ?? 0}
          onChange={(v) => updateSet(clientId, { weight: v })}
          step={step}
          unit="kg"
        />
      </div>
    </details>
  );
}
