"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import { useLiveQuery } from "dexie-react-hooks";
import { localDb } from "@/lib/offline/db";
import { logSet, updateSet, deleteSet } from "@/lib/offline/sync";
import { Stepper } from "@/components/ui/Stepper";
import type { WorkoutExerciseItem } from "@/components/workouts/WorkoutEditor";

export function SetLogger({
  workoutId,
  item,
}: {
  workoutId: string;
  item: WorkoutExerciseItem;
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

  const [reps, setReps] = useState(lastSet?.reps ?? 8);
  const [weight, setWeight] = useState(lastSet?.weight ?? 20);
  const [rpe, setRpe] = useState(lastSet?.rpe ?? 8);
  const [savedLastId, setSavedLastId] = useState<string | null>(null);

  // Keep the quick-entry defaults following the last logged set so each new
  // set starts from where the previous one left off (rarely needs edits).
  const lastSetId = lastSet?.clientId ?? null;
  const prefillKey = useMemo(() => lastSetId, [lastSetId]);
  if (prefillKey !== savedLastId && lastSet) {
    setReps(lastSet.reps ?? reps);
    setWeight(lastSet.weight ?? weight);
    setRpe(lastSet.rpe ?? rpe);
    setSavedLastId(prefillKey);
  }

  async function handleLogSet() {
    await logSet({
      workoutId,
      workoutExerciseId: item.id,
      setNumber: (sets?.length ?? 0) + 1,
      reps,
      weight,
      rpe,
      note: null,
    });
  }

  const done = sets?.length ?? 0;
  const target = item.plannedSets;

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

      {sets && sets.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {sets.map((s) => (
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
                  <span className="text-xs text-muted">✓</span>
                ) : (
                  <span className="text-xs text-accent" title="En attente de synchronisation">
                    ⏳
                  </span>
                )}
                <button
                  aria-label="Supprimer la série"
                  onClick={() => deleteSet(s.clientId)}
                  className="text-muted"
                >
                  ✕
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 rounded-2xl border border-border bg-surface p-4">
        <div className="grid grid-cols-2 gap-2">
          <Stepper label="Reps" value={reps} onChange={setReps} step={1} />
          <Stepper label="Poids" value={weight} onChange={setWeight} step={2.5} unit="kg" />
        </div>
        <div className="mt-2">
          <Stepper label="RPE (difficulté)" value={rpe} onChange={setRpe} step={0.5} min={1} max={10} />
        </div>
        <button
          onClick={handleLogSet}
          className="mt-4 w-full rounded-full bg-accent py-4 text-lg font-semibold text-accent-foreground active:scale-[0.98] transition-transform"
        >
          Valider la série {done + 1}
        </button>
      </div>

      {sets && sets.length > 0 && (
        <EditLastSet clientId={sets[sets.length - 1].clientId} />
      )}
    </div>
  );
}

function EditLastSet({ clientId }: { clientId: string }) {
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
          step={2.5}
          unit="kg"
        />
      </div>
    </details>
  );
}
