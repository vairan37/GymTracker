"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Check, Clock, Plus, X } from "lucide-react";
import clsx from "clsx";
import { useLiveQuery } from "dexie-react-hooks";
import { localDb, liveSetLogs, type LocalSetLog } from "@/lib/offline/db";
import { addStep, logSetGroup, removeSet, removeStep, updateSet } from "@/lib/offline/sync";
import {
  groupSets,
  MAX_DROP_STEPS,
  nextDropWeight,
  nextSetNumber,
  resolveDropSteps,
  parseSetType,
  plannedSetTypeFor,
  SET_TYPE_LABELS,
  type SetGroup,
} from "@/lib/sets";
import { Stepper } from "@/components/ui/Stepper";
import { useToast } from "@/components/system/ToastProvider";
import type { WorkoutExerciseItem } from "@/components/workouts/WorkoutEditor";

export type FooterSecondary = { label: string; onClick: () => void; primary?: boolean };

/** A drop step in the composer: null means "follow the previous step". */
type DraftStep = { reps: number | null; weight: number | null };

export function SetLogger({
  workoutId,
  item,
  footerSecondary,
  userBodyWeightKg,
  userWeightStepKg,
  onComposerResize,
}: {
  workoutId: string;
  item: WorkoutExerciseItem;
  footerSecondary?: FooterSecondary;
  userBodyWeightKg: number | null;
  userWeightStepKg: number;
  /** Height of the fixed composer, which grows with each drop step. */
  onComposerResize?: (height: number) => void;
}) {
  const rows = useLiveQuery(() => liveSetLogs(item.id), [item.id]);
  const sets = useMemo(() => groupSets(rows ?? []), [rows]);

  const lastGroup = sets.length > 0 ? sets[sets.length - 1] : null;
  const lastSet = lastGroup?.main ?? null;
  const setNumber = nextSetNumber(rows ?? []);
  const isBodyweight = item.exercise.equipment?.toLowerCase() === "body weight";
  const hasBodyWeight = isBodyweight && userBodyWeightKg != null;
  // Bodyweight exercise, but we don't know the user's weight: weight stays
  // optional, collapsed behind a toggle instead of forcing a number.
  const needsToggle = isBodyweight && !hasBodyWeight;
  const drop = { amount: item.dropAmount, unit: item.dropUnit };

  // A template that plans a set type decides; otherwise keep doing what the
  // previous set did (a drop set is usually followed by another).
  function defaultDrops(forSet: number, previous: SetGroup<LocalSetLog> | null): DraftStep[] {
    const planned = parseSetType(item.plannedSetType) !== "normal";
    const isDrop = planned ? plannedSetTypeFor(forSet, item) === "drop" : previous?.setType === "drop";
    if (!isDrop) return [];
    const steps = !planned && previous ? previous.steps.length : item.dropSteps;
    return Array.from({ length: Math.max(1, steps - 1) }, () => ({ reps: null, weight: null }));
  }

  const [reps, setReps] = useState(lastSet?.reps ?? 8);
  const [weight, setWeight] = useState(lastSet?.weight ?? (hasBodyWeight ? userBodyWeightKg : isBodyweight ? 0 : 20));
  // RPE hidden for now (kept in the data model, new sets store null) —
  // uncomment these lines, the prefill, the stepper and the two displays
  // below to bring it back, and pass `rpe` instead of null in handleLogSet.
  // const [rpe, setRpe] = useState(lastSet?.rpe ?? 8);
  const [addWeight, setAddWeight] = useState(!needsToggle || (lastSet?.weight ?? 0) > 0);
  const [drops, setDrops] = useState<DraftStep[]>(() => defaultDrops(setNumber, lastGroup));
  const [savedLastId, setSavedLastId] = useState<string | null>(null);
  const showToast = useToast();
  const composerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = composerRef.current;
    if (!el || !onComposerResize) return;
    const observer = new ResizeObserver(() => onComposerResize(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, [onComposerResize]);

  // Keep the quick-entry defaults following the last logged set's main step
  // so each new set starts from where the previous one left off.
  // The drop steps also reset when switching exercise, to that exercise's plan.
  const prefillKey = `${item.id}:${lastSet?.clientId ?? ""}:${setNumber}`;
  if (prefillKey !== savedLastId) {
    if (lastSet) {
      setReps(lastSet.reps ?? reps);
      setWeight(lastSet.weight ?? weight);
      // setRpe(lastSet.rpe ?? rpe);
      setAddWeight(!needsToggle || (lastSet.weight ?? 0) > 0);
    }
    setDrops(defaultDrops(setNumber, lastGroup));
    setSavedLastId(prefillKey);
  }

  const mainWeight = needsToggle && !addWeight ? null : weight;
  // Each untouched step follows the one before it, so changing the main
  // weight re-derives the whole chain.
  const resolvedDrops = resolveDropSteps({ reps, weight: mainWeight }, drops, drop, userWeightStepKg);

  const isDrop = drops.length > 0;

  function toggleDrop() {
    setDrops(isDrop ? [] : Array.from({ length: Math.max(1, item.dropSteps - 1) }, () => ({ reps: null, weight: null })));
  }

  function editDrop(index: number, patch: Partial<DraftStep>) {
    setDrops((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));
  }

  async function handleLogSet() {
    await logSetGroup({
      workoutId,
      workoutExerciseId: item.id,
      setType: isDrop ? "drop" : "normal",
      steps: [{ reps, weight: mainWeight, rpe: null /* RPE hidden: rpe */ }, ...resolvedDrops.map((d) => ({ ...d, rpe: null }))],
    });
    showToast("Série enregistrée");
  }

  function handleAddStepTo(group: SetGroup<LocalSetLog>) {
    const last = group.steps[group.steps.length - 1];
    void addStep(workoutId, item.id, group.setNumber, {
      reps: last.reps,
      weight: last.weight == null ? null : nextDropWeight(last.weight, drop, userWeightStepKg),
      rpe: null,
    });
  }

  const done = sets.length;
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
          const g = sets[i];
          if (g) {
            return (
              <LoggedSet
                key={g.main.clientId}
                group={g}
                onRemoveSet={() => removeSet(workoutId, item.id, g.setNumber)}
                onRemoveStep={(clientId) => removeStep(workoutId, item.id, clientId)}
                onAddStep={g === lastGroup ? () => handleAddStepTo(g) : undefined}
              />
            );
          }
          return (
            <li
              key={`upcoming-${i}`}
              className="rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted"
            >
              Série {i + 1} — à venir
              {plannedSetTypeFor(i + 1, item) === "drop" && <> · {SET_TYPE_LABELS.drop.toLowerCase()}</>}
            </li>
          );
        })}
      </ul>

      {lastSet && <EditLastSet clientId={lastSet.clientId} step={userWeightStepKg} />}

      <div
        ref={composerRef}
        className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-0 right-0 z-30 mx-auto max-w-lg px-4"
      >
        <div className="rounded-2xl border border-border bg-surface p-4 shadow-lg">
          <div className="mb-2 flex items-center gap-2">
            <button
              type="button"
              aria-pressed={isDrop}
              onClick={toggleDrop}
              className={clsx(
                "rounded-pill border px-3 py-1 text-xs font-semibold",
                isDrop ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted"
              )}
            >
              {SET_TYPE_LABELS.drop}
            </button>
            {isDrop && drops.length < MAX_DROP_STEPS - 1 && (
              <button
                type="button"
                onClick={() => setDrops((prev) => [...prev, { reps: null, weight: null }])}
                className="flex items-center gap-1 rounded-pill border border-dashed border-border px-3 py-1 text-xs font-semibold text-muted"
              >
                <Plus className="h-3 w-3" /> Palier
              </button>
            )}
          </div>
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
          {isDrop && (
            <ol className="mt-2 space-y-1.5 border-l-2 border-accent/40 pl-2">
              {resolvedDrops.map((d, i) => (
                <li key={i} className="flex items-center gap-1">
                  <span className="w-5 shrink-0 text-xs font-semibold text-muted">P{i + 2}</span>
                  <Stepper
                    size="sm"
                    label={`Reps palier ${i + 2}`}
                    value={d.reps}
                    onChange={(v) => editDrop(i, { reps: v })}
                    step={1}
                  />
                  {d.weight != null && (
                    <Stepper
                      size="sm"
                      label={`Poids palier ${i + 2} (kg)`}
                      value={d.weight}
                      onChange={(v) => editDrop(i, { weight: v })}
                      step={userWeightStepKg}
                    />
                  )}
                  <button
                    type="button"
                    aria-label={`Retirer le palier ${i + 2}`}
                    onClick={() => setDrops((prev) => prev.filter((_, j) => j !== i))}
                    className="shrink-0 p-1 text-muted"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ol>
          )}
          {/* RPE hidden for now:
          <div className="mt-2">
            <Stepper label="RPE (difficulté)" value={rpe} onChange={setRpe} step={0.5} min={1} max={10} />
          </div>
          */}
          <div className="mt-4 flex gap-2">
            <button
              onClick={handleLogSet}
              className="flex-1 rounded-full bg-accent py-4 text-lg font-semibold text-accent-foreground active:scale-[0.98] transition-transform"
            >
              Valider la série {setNumber}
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

function SyncIcon({ synced }: { synced: boolean }) {
  return synced ? (
    <Check className="h-3.5 w-3.5 text-muted" />
  ) : (
    <Clock className="h-3.5 w-3.5 text-accent" aria-label="En attente de synchronisation" />
  );
}

function LoggedSet({
  group,
  onRemoveSet,
  onRemoveStep,
  onAddStep,
}: {
  group: SetGroup<LocalSetLog>;
  onRemoveSet: () => void;
  onRemoveStep: (clientId: string) => void;
  /** Only offered on the latest set — the one you'd extend at the gym. */
  onAddStep?: () => void;
}) {
  const s = group.main;
  const synced = group.steps.every((step) => step.syncedAt);
  const addStepButton = onAddStep && (
    <button
      aria-label="Ajouter un palier"
      onClick={onAddStep}
      className="flex items-center gap-0.5 rounded-pill border border-dashed border-border px-2 py-0.5 text-xs text-muted"
    >
      <Plus className="h-3 w-3" /> Palier
    </button>
  );
  const removeSetButton = (
    <button aria-label="Supprimer la série" onClick={onRemoveSet} className="text-muted">
      <X className="h-4 w-4" />
    </button>
  );

  if (group.setType !== "drop") {
    return (
      <li className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2 text-sm">
        <span>
          Série {s.setNumber} — {s.weight ?? "–"} kg × {s.reps ?? "–"} reps
          {/* RPE hidden for now: {s.rpe != null && <> · RPE {s.rpe}</>} */}
        </span>
        <span className="flex items-center gap-2">
          {addStepButton}
          <SyncIcon synced={synced} />
          {removeSetButton}
        </span>
      </li>
    );
  }

  return (
    <li className="rounded-lg border border-border bg-surface px-3 py-2 text-sm">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2">
          Série {s.setNumber}
          <span className="rounded-pill bg-accent-100 px-2 py-0.5 text-[10px] font-semibold text-accent-700">
            {SET_TYPE_LABELS.drop}
          </span>
          {/* RPE hidden for now: {s.rpe != null && <span className="text-muted">RPE {s.rpe}</span>} */}
        </span>
        <span className="flex items-center gap-2">
          {addStepButton}
          <SyncIcon synced={synced} />
          {removeSetButton}
        </span>
      </div>
      <ol className="mt-1 space-y-0.5 border-l-2 border-accent/40 pl-3">
        {group.steps.map((step) => (
          <li key={step.clientId} className="flex items-center justify-between">
            <span className={clsx(step.dropIndex > 0 && "text-muted")}>
              {step.weight ?? "–"} kg × {step.reps ?? "–"} reps
            </span>
            {step.dropIndex > 0 && (
              <button
                aria-label="Retirer le palier"
                onClick={() => onRemoveStep(step.clientId)}
                className="text-muted"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </li>
        ))}
      </ol>
    </li>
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
