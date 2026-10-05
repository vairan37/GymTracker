"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { Check, Clock, Link2, Link2Off, Plus, X } from "lucide-react";
import clsx from "clsx";
import { useLiveQuery } from "dexie-react-hooks";
import { localDb, liveSetLogs, type LocalSetLog } from "@/lib/offline/db";
import { addStep, logSetGroup, removeSet, removeStep, updateSet } from "@/lib/offline/sync";
import {
  formatStepLoad,
  groupSets,
  MAX_DROP_STEPS,
  nextDropWeight,
  nextSetNumber,
  resolveDropSteps,
  resolveRightSide,
  parseSetType,
  plannedSetTypeFor,
  SET_TYPE_LABELS,
  SIDE_LABELS,
  type SetGroup,
} from "@/lib/sets";
import { Stepper } from "@/components/ui/Stepper";
import { useToast } from "@/components/system/ToastProvider";
import type { SessionExerciseItem } from "./ActiveSession";

export type FooterSecondary = { label: string; onClick: () => void; primary?: boolean };

/**
 * A drop step in the composer. Left values left null follow the previous
 * step; right values left null mirror the left side of the same step.
 */
type DraftStep = { reps: number | null; weight: number | null; repsRight: number | null; weightRight: number | null };
/** Right-side overrides of the main step; null mirrors the left side. */
type RightOverride = { reps: number | null; weight: number | null };

const EMPTY_STEP: DraftStep = { reps: null, weight: null, repsRight: null, weightRight: null };
const MIRROR: RightOverride = { reps: null, weight: null };

export const UNILATERAL_LABEL = "Unilatéral";

export function SetLogger({
  workoutId,
  item,
  footerSecondary,
  userBodyWeightKg,
  userWeightStepKg,
  onComposerResize,
}: {
  workoutId: string;
  item: SessionExerciseItem;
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
    return Array.from({ length: Math.max(1, steps - 1) }, () => EMPTY_STEP);
  }

  // Unilateral follows the previous set of this session, else how this
  // exercise was last done in another session.
  function defaultUnilateral(previous: SetGroup<LocalSetLog> | null): boolean {
    return previous ? previous.main.unilateral : item.lastUnilateral;
  }

  // An asymmetric previous set keeps its right side; a symmetric one mirrors.
  function defaultRight(previous: LocalSetLog | null): RightOverride {
    if (!previous?.unilateral) return MIRROR;
    return {
      reps: previous.repsRight !== previous.reps ? previous.repsRight : null,
      weight: previous.weightRight !== previous.weight ? previous.weightRight : null,
    };
  }

  const [reps, setReps] = useState(lastSet?.reps ?? 8);
  const [weight, setWeight] = useState(lastSet?.weight ?? (hasBodyWeight ? userBodyWeightKg : isBodyweight ? 0 : 20));
  // RPE hidden for now (kept in the data model, new sets store null) —
  // uncomment these lines, the prefill, the stepper and the two displays
  // below to bring it back, and pass `rpe` instead of null in handleLogSet.
  // const [rpe, setRpe] = useState(lastSet?.rpe ?? 8);
  const [addWeight, setAddWeight] = useState(!needsToggle || (lastSet?.weight ?? 0) > 0);
  const [drops, setDrops] = useState<DraftStep[]>(() => defaultDrops(setNumber, lastGroup));
  const [unilateral, setUnilateral] = useState(() => defaultUnilateral(lastGroup));
  const [right, setRight] = useState<RightOverride>(() => defaultRight(lastSet));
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
    setUnilateral(defaultUnilateral(lastGroup));
    setRight(defaultRight(lastSet));
    setSavedLastId(prefillKey);
  }

  const mainWeight = needsToggle && !addWeight ? null : weight;
  // Each untouched step follows the one before it, so changing the main
  // weight re-derives the whole chain.
  const resolvedDrops = resolveDropSteps({ reps, weight: mainWeight }, drops, drop, userWeightStepKg);
  // Every step, main first: the left side (or the only side), then the right.
  const leftSteps = [{ reps, weight: mainWeight }, ...resolvedDrops];
  const rightSteps = resolveRightSide(
    leftSteps,
    [{ reps: null, weight: null }, ...drops],
    [right, ...drops.map((d) => ({ reps: d.repsRight, weight: d.weightRight }))],
    drop,
    userWeightStepKg
  );
  const rightEdited = [right, ...drops].some((o) => o.reps != null || o.weight != null);

  const isDrop = drops.length > 0;

  function toggleDrop() {
    setDrops(isDrop ? [] : Array.from({ length: Math.max(1, item.dropSteps - 1) }, () => EMPTY_STEP));
  }

  function mirrorLeft() {
    setRight(MIRROR);
    setDrops((prev) => prev.map((d) => ({ ...d, repsRight: null, weightRight: null })));
  }

  function editDrop(index: number, patch: Partial<DraftStep>) {
    setDrops((prev) => prev.map((d, i) => (i === index ? { ...d, ...patch } : d)));
  }

  async function handleLogSet() {
    await logSetGroup({
      workoutId,
      workoutExerciseId: item.id,
      setType: isDrop ? "drop" : "normal",
      unilateral,
      steps: leftSteps.map((l, i) => ({
        reps: l.reps,
        weight: l.weight,
        rpe: null /* RPE hidden: i === 0 ? rpe : null */,
        repsRight: unilateral ? rightSteps[i].reps : null,
        weightRight: unilateral ? rightSteps[i].weight : null,
      })),
    });
    showToast("Série enregistrée");
  }

  function handleAddStepTo(group: SetGroup<LocalSetLog>) {
    const last = group.steps[group.steps.length - 1];
    const dropFrom = (w: number | null) => (w == null ? null : nextDropWeight(w, drop, userWeightStepKg));
    void addStep(workoutId, item.id, group.setNumber, {
      reps: last.reps,
      weight: dropFrom(last.weight),
      rpe: null,
      repsRight: last.repsRight,
      weightRight: dropFrom(last.weightRight),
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
            <ToggleChip active={isDrop} onClick={toggleDrop}>
              {SET_TYPE_LABELS.drop}
            </ToggleChip>
            {isDrop && drops.length < MAX_DROP_STEPS - 1 && (
              <button
                type="button"
                onClick={() => setDrops((prev) => [...prev, EMPTY_STEP])}
                className="flex items-center gap-1 rounded-pill border border-dashed border-border px-3 py-1 text-xs font-semibold text-muted"
              >
                <Plus className="h-3 w-3" /> Palier
              </button>
            )}
            {/* Top-right corner of the card. */}
            <div className="ml-auto">
              <ToggleChip active={unilateral} onClick={() => setUnilateral((u) => !u)}>
                {UNILATERAL_LABEL}
              </ToggleChip>
            </div>
          </div>
          {unilateral ? (
            // One row per side, headers once — the same grid as the drop
            // steps below, so main and drop rows line up.
            <div className="space-y-1 border-l-2 border-transparent pl-2">
              <div className="flex items-center gap-1 text-center text-[11px] font-medium text-muted">
                <span className="w-5 shrink-0" />
                <div className="flex min-w-0 flex-1 items-center gap-1">
                  <span className="w-3 shrink-0" />
                  <span className="flex-1">Reps</span>
                  {mainWeight != null && <span className="flex-1">Poids (kg)</span>}
                </div>
                <span className="w-7 shrink-0" />
              </div>
              <div className="flex items-center gap-1">
                <span className="w-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <StepRow
                    side={SIDE_LABELS.left}
                    label="gauche"
                    reps={reps}
                    weight={mainWeight}
                    onReps={setReps}
                    onWeight={setWeight}
                    step={userWeightStepKg}
                  />
                </div>
                <span className="w-7 shrink-0" />
              </div>
              <div className="flex items-center gap-1">
                <span className="w-5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <StepRow
                    side={SIDE_LABELS.right}
                    label="droite"
                    reps={rightSteps[0].reps}
                    weight={rightSteps[0].weight}
                    onReps={(v) => setRight((o) => ({ ...o, reps: v }))}
                    onWeight={(v) => setRight((o) => ({ ...o, weight: v }))}
                    step={userWeightStepKg}
                  />
                </div>
                <span className="flex w-7 shrink-0 justify-center">
                  {/* Linked: D follows G. Unlinked (D edited): tap to link again. */}
                  {rightEdited ? (
                    <button
                      type="button"
                      onClick={mirrorLeft}
                      aria-label={`Relier ${SIDE_LABELS.right} à ${SIDE_LABELS.left}`}
                      title={`Relier ${SIDE_LABELS.right} à ${SIDE_LABELS.left}`}
                      className="py-1 text-accent"
                    >
                      <Link2Off className="h-4 w-4" />
                    </button>
                  ) : (
                    <span
                      role="img"
                      aria-label={`${SIDE_LABELS.right} suit ${SIDE_LABELS.left}`}
                      title={`${SIDE_LABELS.right} suit ${SIDE_LABELS.left}`}
                      className="text-muted"
                    >
                      <Link2 className="h-4 w-4" />
                    </span>
                  )}
                </span>
              </div>
              {needsToggle && !addWeight && (
                <button
                  type="button"
                  onClick={() => setAddWeight(true)}
                  className="w-full rounded-lg border border-dashed border-border py-2 text-sm text-muted active:bg-border"
                >
                  + Ajouter du lest
                </button>
              )}
            </div>
          ) : (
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
          )}
          {isDrop && (
            // Unilateral: each step is a G/D pair, so a rule between steps
            // (and above the first one) keeps the pairs apart.
            <ol
              className={clsx(
                "mt-2 border-l-2 border-accent/40 pl-2",
                unilateral ? "divide-y divide-border border-t border-t-border" : "space-y-1.5"
              )}
            >
              {resolvedDrops.map((d, i) => (
                <li key={i} className={clsx("flex items-center gap-1", unilateral && "py-1.5")}>
                  <span className="w-5 shrink-0 text-xs font-semibold text-muted">P{i + 2}</span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <StepRow
                      side={unilateral ? SIDE_LABELS.left : undefined}
                      label={unilateral ? `palier ${i + 2} ${SIDE_LABELS.left}` : `palier ${i + 2}`}
                      reps={d.reps}
                      weight={d.weight}
                      onReps={(v) => editDrop(i, { reps: v })}
                      onWeight={(v) => editDrop(i, { weight: v })}
                      step={userWeightStepKg}
                    />
                    {unilateral && (
                      <StepRow
                        side={SIDE_LABELS.right}
                        label={`palier ${i + 2} ${SIDE_LABELS.right}`}
                        reps={rightSteps[i + 1].reps}
                        weight={rightSteps[i + 1].weight}
                        onReps={(v) => editDrop(i, { repsRight: v })}
                        onWeight={(v) => editDrop(i, { weightRight: v })}
                        step={userWeightStepKg}
                      />
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Retirer le palier ${i + 2}`}
                    onClick={() => setDrops((prev) => prev.filter((_, j) => j !== i))}
                    className="flex w-7 shrink-0 justify-center py-1 text-muted"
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
          Série {s.setNumber} — {formatStepLoad(s)}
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
              {formatStepLoad(step)}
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

function ToggleChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        "rounded-pill border px-3 py-1 text-xs font-semibold",
        active ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted"
      )}
    >
      {children}
    </button>
  );
}

/** A drop step's compact reps/weight, optionally tagged with its side. */
function StepRow({
  side,
  label,
  reps,
  weight,
  onReps,
  onWeight,
  step,
}: {
  side?: string;
  label: string;
  reps: number;
  weight: number | null;
  onReps: (v: number) => void;
  onWeight: (v: number) => void;
  step: number;
}) {
  const suffix = ` ${label}`;
  return (
    <div className="flex items-center gap-1">
      {side && <span className="w-3 shrink-0 text-[11px] font-semibold text-muted">{side}</span>}
      <Stepper size="sm" label={`Reps${suffix}`} value={reps} onChange={onReps} step={1} />
      {weight != null && <Stepper size="sm" label={`Poids${suffix} (kg)`} value={weight} onChange={onWeight} step={step} />}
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
          label={set.unilateral ? `Reps ${SIDE_LABELS.left}` : "Reps"}
          value={set.reps ?? 0}
          onChange={(v) => updateSet(clientId, { reps: v })}
          step={1}
        />
        <Stepper
          label={set.unilateral ? `Poids ${SIDE_LABELS.left}` : "Poids"}
          value={set.weight ?? 0}
          onChange={(v) => updateSet(clientId, { weight: v })}
          step={step}
          unit="kg"
        />
      </div>
      {set.unilateral && (
        <div className="mt-2 flex gap-2">
          <Stepper
            label={`Reps ${SIDE_LABELS.right}`}
            value={set.repsRight ?? 0}
            onChange={(v) => updateSet(clientId, { repsRight: v })}
            step={1}
          />
          <Stepper
            label={`Poids ${SIDE_LABELS.right}`}
            value={set.weightRight ?? 0}
            onChange={(v) => updateSet(clientId, { weightRight: v })}
            step={step}
            unit="kg"
          />
        </div>
      )}
    </details>
  );
}
