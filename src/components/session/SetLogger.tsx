import { useEffect, useMemo, useRef, useState } from "react";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { Check, Clock, CornerDownLeft, Info, Lightbulb, Trophy, Link2, Link2Off, MoreHorizontal, Plus, Replace, StickyNote, ListPlus, Trash2, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import clsx from "clsx";
import { useLiveQuery } from "dexie-react-hooks";
import { localDb, liveSetLogs, type LocalSetLog } from "@/lib/offline/db";
import { addStep, logSetGroup, removeSet, removeStep, updateSet } from "@/lib/offline/writes";
import {
  formatStepLoad,
  groupSets,
  MAX_DROP_STEPS,
  nextDropWeight,
  nextSetNumber,
  resolveDropSteps,
  resolveRightSide,
  plannedSetTypeFor,
  SET_TYPE_LABELS,
  SIDE_LABELS,
  type SetGroup,
} from "@/lib/sets";
import { Stepper } from "@/components/ui/Stepper";
import { ExerciseDetailSheet } from "@/components/workouts/ExerciseDetailSheet";
import { useExerciseNote } from "@/components/exercises/ExerciseNote";
import { startRest } from "@/lib/restTimer";
import { useToast } from "@/components/system/ToastProvider";
import { composerDefaults, type DraftStep } from "@/lib/prefill";
import { enterLogsSet } from "@/lib/deskSession";
import type { SessionExerciseItem } from "./ActiveSession";
import { ChangeExercise } from "./ChangeExercise";
import { DistanceComposer } from "./DistanceComposer";
import { DurationComposer, durationLabel, EditLastDurationSet } from "./DurationComposer";
import { formatDistance, formatDuration, formatDurationSet, parseTrackMode } from "@/lib/trackMode";
import { AddExercise } from "./AddExercise";
import { useRemoveExercise } from "./RemoveExercise";
import { useResetToTemplate } from "./ResetToTemplate";
import { exerciseSessions, quickStats, recordSetNumber, type UserSetLogRow } from "@/lib/stats";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatNumber } from "@/components/stats/format";

export type FooterSecondary = { label: React.ReactNode; onClick: () => void; primary?: boolean };

/** Right-side overrides of the main step; null mirrors the left side. */
type RightOverride = { reps: number | null; weight: number | null };

const EMPTY_STEP: DraftStep = { reps: null, weight: null, repsRight: null, weightRight: null };

export const UNILATERAL_LABEL = "Unilatéral";

export function SetLogger({
  workoutId,
  item,
  footerSecondary,
  userBodyWeightKg,
  userWeightStepKg,
  userRestSeconds,
  onComposerResize,
  sessionExerciseIds,
  onShow,
  variant = "phone",
  keyboard = true,
}: {
  workoutId: string;
  item: SessionExerciseItem;
  footerSecondary?: FooterSecondary;
  userBodyWeightKg: number | null;
  userWeightStepKg: number;
  /** Rest timer started after each logged set, in seconds; 0 = off. */
  userRestSeconds: number;
  /** Height of the fixed composer, which grows with each drop step. */
  onComposerResize?: (height: number) => void;
  /** Exercises of the whole session, not offered when adding or changing one. */
  sessionExerciseIds: readonly string[];
  /** After « Ajouter un exercice »: the workout exercise to show. */
  onShow: (workoutExerciseId: string) => void;
  /** "desk": composer inside the card (not fixed), big header, Enter logs the set. */
  variant?: "phone" | "desk";
  /** Desk: Enter logs the set; off while the end-of-session screen shows. */
  keyboard?: boolean;
}) {
  const desk = variant === "desk";
  // Cardio, planks: a time or a distance per set instead of reps × weight.
  const mode = parseTrackMode(item.trackMode);
  const cardioMode = mode !== "reps";
  const rows = useLiveQuery(() => liveSetLogs(item.id), [item.id]);
  const sets = useMemo(() => groupSets(rows ?? []), [rows]);
  // The set that beat the exercise's load record today, if any (one per exercise).
  const recordSet = useMemo(
    () => recordSetNumber(item.liftHistory, todayRowsOf(rows, item, workoutId), userBodyWeightKg),
    [rows, item, workoutId, userBodyWeightKg]
  );

  const lastGroup = sets.length > 0 ? sets[sets.length - 1] : null;
  const lastSet = lastGroup?.main ?? null;
  const setNumber = nextSetNumber(rows ?? []);
  const isBodyweight = item.exercise.equipment?.toLowerCase() === "body weight";
  const hasBodyWeight = isBodyweight && userBodyWeightKg != null;
  // Bodyweight exercise, but we don't know the user's weight: weight stays
  // optional, collapsed behind a toggle instead of forcing a number.
  const needsToggle = isBodyweight && !hasBodyWeight;
  const drop = { amount: item.dropAmount, unit: item.dropUnit };

  /** Where the next set starts from: see composerDefaults. */
  function defaultsFor(forSet: number, previous: SetGroup<LocalSetLog> | null) {
    return composerDefaults({
      setNumber: forSet,
      plan: item,
      previous: previous && { setType: previous.setType, unilateral: previous.main.unilateral, steps: previous.steps },
      history: item.lastTime,
      bodyWeightKg: hasBodyWeight ? userBodyWeightKg : null,
    });
  }

  const [reps, setReps] = useState(lastSet?.reps ?? 8);
  const [weight, setWeight] = useState(lastSet?.weight ?? (hasBodyWeight ? userBodyWeightKg : isBodyweight ? 0 : 20));
  // RPE hidden for now (kept in the data model, new sets store null) —
  // uncomment these lines, the prefill, the stepper and the two displays
  // below to bring it back, and pass `rpe` instead of null in handleLogSet.
  // const [rpe, setRpe] = useState(lastSet?.rpe ?? 8);
  const [addWeight, setAddWeight] = useState(!needsToggle || (lastSet?.weight ?? 0) > 0);
  // Set on the first render by the prefill below.
  const [drops, setDrops] = useState<DraftStep[]>([]);
  const [unilateral, setUnilateral] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [picker, setPicker] = useState<"add" | "change" | null>(null);
  const [right, setRight] = useState<RightOverride>({ reps: null, weight: null });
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

  // Re-prefill whenever the next set changes (exercise switched, set logged
  // or deleted): from last time's same set, this session's previous set, or
  // last time's last set — suggestions only, every input stays editable.
  // The exercise id too: a swap keeps the row (item.id) but not the history.
  const prefillKey = `${item.id}:${item.exercise.id}:${lastSet?.clientId ?? ""}:${setNumber}`;
  if (prefillKey !== savedLastId) {
    const defaults = defaultsFor(setNumber, lastGroup);
    if (defaults.main) {
      setReps(defaults.main.reps ?? reps);
      setWeight(defaults.main.weight ?? weight);
      // setRpe(lastSet.rpe ?? rpe);
      setAddWeight(!needsToggle || (defaults.main.weight ?? 0) > 0);
    }
    setDrops(defaults.drops);
    setUnilateral(defaults.unilateral);
    setRight(defaults.right);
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
    setRight({ reps: null, weight: null });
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
    startRest(userRestSeconds, `/workouts/${workoutId}/active`);
  }

  // Desktop: Enter logs the set, unless typing text or a sheet is open.
  const logRef = useRef(handleLogSet);
  useEffect(() => {
    logRef.current = handleLogSet;
  });
  useEffect(() => {
    // Duration mode: the duration composer handles Enter itself.
    if (!desk || !keyboard || infoOpen || picker || cardioMode) return;
    function onKey(e: KeyboardEvent) {
      const t = e.target instanceof HTMLElement ? e.target : null;
      const target = {
        tagName: t?.tagName ?? "BODY",
        type: t instanceof HTMLInputElement ? t.type : "",
        isContentEditable: !!t?.isContentEditable,
        interactive: !!t?.closest("button, a, summary, select, [role=button], [role=dialog], [role=menu], [role=radio]"),
      };
      if (!enterLogsSet(e, target)) return;
      e.preventDefault();
      void logRef.current();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [desk, keyboard, infoOpen, picker, cardioMode]);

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

  // The user's note (machine settings…): a muted line under the name.
  const note = useExerciseNote(item.exercise.id);

  const done = sets.length;
  const target = item.plannedSets;
  const slots = Math.max(target, done);

  const templateReset = useResetToTemplate(workoutId);
  const removal = useRemoveExercise({ workoutExerciseId: item.id, exercise: item.exercise, doneSets: done });

  const menu = (
    <ExerciseMenu
      rows={rows}
      item={item}
      workoutId={workoutId}
      userBodyWeightKg={userBodyWeightKg}
      onShowInfo={() => setInfoOpen(true)}
      onAdd={() => setPicker("add")}
      onChange={() => setPicker("change")}
      onRemove={sessionExerciseIds.length > 1 ? removal.request : null}
      onResetToTemplate={templateReset.request}
      hasNote={!!note.text}
      onNote={note.start}
    />
  );

  return (
    <div className={clsx(desk && "flex h-full flex-col")}>
      {desk ? (
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-heading text-2xl font-bold">{item.exercise.name}</h2>
            {cardioMode ? (
              <LastDurationLine item={item} />
            ) : (
              <QuickFigures rows={rows} item={item} workoutId={workoutId} userBodyWeightKg={userBodyWeightKg} />
            )}
            {note.line && <div className="mt-0.5 flex">{note.line}</div>}
            {note.editor}
          </div>
          {menu}
        </div>
      ) : (
      <div className="flex items-center gap-3 pt-1">
        <ExerciseImage src={item.exercise.image} alt="" size={48} className="h-12 w-12 shrink-0 rounded-lg object-cover bg-surface" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{item.exercise.name}</p>
          <p className="text-sm text-muted">
            {done}/{target} série{target > 1 ? "s" : ""}
          </p>
          {note.line && <div className="flex">{note.line}</div>}
        </div>
        {menu}
      </div>
      )}
      {!desk && note.editor}
      {infoOpen && <ExerciseDetailSheet exercise={item.exercise} onClose={() => setInfoOpen(false)} />}
      {removal.dialog}
      {templateReset.dialog}
      {picker === "change" && (
        <ChangeExercise
          workoutExerciseId={item.id}
          exercise={item.exercise}
          doneSets={done}
          sessionExerciseIds={sessionExerciseIds}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === "add" && (
        <AddExercise
          workoutId={workoutId}
          afterWorkoutExerciseId={item.id}
          sessionExerciseIds={sessionExerciseIds}
          onAdded={onShow}
          onClose={() => setPicker(null)}
        />
      )}

      <ul className="mt-3 space-y-1.5">
        {Array.from({ length: slots }, (_, i) => {
          const g = sets[i];
          if (g) {
            return (
              <LoggedSet
                key={g.main.clientId}
                group={g}
                record={g.setNumber === recordSet}
                onRemoveSet={() => removeSet(workoutId, item.id, g.setNumber)}
                onRemoveStep={(clientId) => removeStep(workoutId, item.id, clientId)}
                onAddStep={g === lastGroup ? () => handleAddStepTo(g) : undefined}
              />
            );
          }
          return (
            <li
              key={`upcoming-${i}`}
              className="flex items-center gap-2 rounded-lg border border-dashed border-border px-3 py-2 text-sm text-muted"
            >
              <SetNumber n={i + 1} upcoming />
              {mode === "distance"
                ? item.plannedDistanceKm != null && <> · {formatDistance(item.plannedDistanceKm)}</>
                : mode === "duration"
                ? item.plannedDurationSec != null && <> · {formatDuration(item.plannedDurationSec)}</>
                : plannedSetTypeFor(i + 1, item) === "drop" && <> · {SET_TYPE_LABELS.drop.toLowerCase()}</>}
            </li>
          );
        })}
      </ul>

      {lastSet &&
        // In those modes the composer itself corrects the last set.
        (lastSet.durationSec != null ? (
          !cardioMode && <EditLastDurationSet clientId={lastSet.clientId} />
        ) : (
          <EditLastSet clientId={lastSet.clientId} step={userWeightStepKg} />
        ))}

      <div
        ref={composerRef}
        className={
          desk
            ? "mt-auto pt-4"
            : "fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-0 right-0 z-30 mx-auto max-w-lg px-4 lg:bottom-4 lg:left-[calc(14rem+2rem)] lg:right-4"
        }
      >
        {mode === "distance" ? (
          <DistanceComposer
            workoutId={workoutId}
            item={item}
            setNumber={setNumber}
            previous={lastSet}
            footerSecondary={footerSecondary}
            userRestSeconds={userRestSeconds}
            desk={desk}
            keyboard={keyboard && !infoOpen && !picker}
          />
        ) : mode === "duration" ? (
          <DurationComposer
            workoutId={workoutId}
            item={item}
            setNumber={setNumber}
            previous={lastSet}
            footerSecondary={footerSecondary}
            userRestSeconds={userRestSeconds}
            desk={desk}
            keyboard={keyboard && !infoOpen && !picker}
          />
        ) : (
        <div className={desk ? "rounded-2xl bg-surface p-4" : "rounded-2xl border border-border bg-surface p-4 shadow-lg"}>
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
            <Stepper label="Reps" value={reps} onChange={setReps} step={1} half />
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
              {desk && <CornerDownLeft className="ml-2 inline h-5 w-5 align-[-3px]" />}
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
        )}
      </div>
    </div>
  );
}

/** Today's sets of the exercise, as stats rows (see exerciseSessions). */
function todayRowsOf(rows: LocalSetLog[] | undefined, item: SessionExerciseItem, workoutId: string): UserSetLogRow[] {
  const now = new Date();
  // Duration sets have no load: kept out of the PR / 1RM / record figures.
  return (rows ?? []).filter((r) => r.durationSec == null).map((r) => ({
    workoutExerciseId: r.workoutExerciseId,
    setNumber: r.setNumber,
    setType: r.setType,
    dropIndex: r.dropIndex,
    unilateral: r.unilateral,
    repsRight: r.repsRight,
    weightRight: r.weightRight,
    exerciseId: item.exercise.id,
    exerciseName: item.exercise.name,
    target: item.exercise.target,
    equipment: item.exercise.equipment,
    weight: r.weight,
    reps: r.reps,
    createdAt: new Date(r.createdAt),
    workoutId,
    workoutName: "",
    day: now,
  }));
}

/**
 * PR / 1RM / average of the exercise: earlier sessions from the server plus
 * today's live sets, so a record beaten now shows at once.
 */
function useQuickFigures(
  rows: LocalSetLog[] | undefined,
  item: SessionExerciseItem,
  workoutId: string,
  userBodyWeightKg: number | null
) {
  const stats = useMemo(() => {
    const today = exerciseSessions(todayRowsOf(rows, item, workoutId), userBodyWeightKg);
    return quickStats([...item.liftHistory, ...today]);
  }, [rows, item, workoutId, userBodyWeightKg]);

  const half = (v: number | null) => (v == null ? null : Math.round(v * 2) / 2);
  const figures = [
    { label: "PR", value: stats.pr },
    // Rounded to the half kilo, like on the stats page.
    { label: "1RM", value: half(stats.oneRepMax) },
    // Mean of the heaviest load of the last 5 sessions (QUICK_STATS_SESSIONS).
    { label: "Moy", value: half(stats.average) },
  ];
  const hasHistory = stats.pr != null || stats.oneRepMax != null;
  return { figures, hasHistory };
}

/** Desktop header line of a duration exercise: last time's sets, or « Première fois ». */
function LastDurationLine({ item }: { item: SessionExerciseItem }) {
  const timed = item.lastTime.filter((h) => h.durationSec != null);
  if (timed.length === 0) return <p className="text-xs text-muted">Première fois</p>;
  return (
    <p className="truncate text-xs text-muted tabular-nums">
      Dernière fois{" "}
      <span className="font-mono font-bold text-foreground">
        {timed.map((h) => formatDurationSet({ durationSec: h.durationSec ?? null, distanceKm: h.distanceKm ?? null })).join(" · ")}
      </span>
    </p>
  );
}

/** Desktop header line under the exercise name: PR · 1RM · Moy. */
function QuickFigures({
  rows,
  item,
  workoutId,
  userBodyWeightKg,
}: {
  rows: LocalSetLog[] | undefined;
  item: SessionExerciseItem;
  workoutId: string;
  userBodyWeightKg: number | null;
}) {
  const { figures, hasHistory } = useQuickFigures(rows, item, workoutId, userBodyWeightKg);
  if (!hasHistory) return <p className="text-xs text-muted">Première fois</p>;
  return (
    <p className="whitespace-nowrap text-xs text-muted tabular-nums">
      {figures.map((f, i) => (
        <span key={f.label}>
          {i > 0 && " · "}
          {f.label}{" "}
          <span className="font-mono font-bold text-foreground">
            {f.value == null ? "–" : `${formatNumber(f.value)} kg`}
          </span>
        </span>
      ))}
    </p>
  );
}

/**
 * "⋯" menu of the exercise header: its PR / 1RM / average, then replacing
 * the exercise for this session, then the exercise info sheet. Stats = earlier sessions from the server plus today's
 * live sets, so a record beaten now shows at once.
 */
function ExerciseMenu({
  rows,
  item,
  workoutId,
  userBodyWeightKg,
  onShowInfo,
  onAdd,
  onChange,
  onRemove,
  onResetToTemplate,
  hasNote,
  onNote,
}: {
  rows: LocalSetLog[] | undefined;
  item: SessionExerciseItem;
  workoutId: string;
  userBodyWeightKg: number | null;
  onShowInfo: () => void;
  onAdd: () => void;
  onChange: () => void;
  /** Null when it is the session's only exercise: a session keeps one. */
  onRemove: (() => void) | null;
  /** Null while the session matches its template: the entry is not shown. */
  onResetToTemplate: (() => void) | null;
  hasNote: boolean;
  onNote: () => void;
}) {
  // The note field opens once the menu has closed: its focus going back to
  // the ⋯ button would blur the field, which saves and closes it at once.
  const noteRequested = useRef(false);
  const { figures, hasHistory } = useQuickFigures(rows, item, workoutId, userBodyWeightKg);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions sur ${item.exercise.name}`}
          className="shrink-0 rounded-full border border-border p-2 text-muted active:bg-border"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        onCloseAutoFocus={(e) => {
          if (!noteRequested.current) return;
          noteRequested.current = false;
          e.preventDefault();
          onNote();
        }}
      >
        {hasHistory ? (
          <p className="whitespace-nowrap px-2 py-1.5 text-xs text-muted tabular-nums">
            {figures.map((f, i) => (
              <span key={f.label}>
                {i > 0 && " · "}
                {f.label}{" "}
                <span className="font-medium text-foreground">
                  {f.value == null ? (
                    "–"
                  ) : (
                    <>
                      {formatNumber(f.value)}
                      <span className="ml-px text-[10px]">kg</span>
                    </>
                  )}
                </span>
              </span>
            ))}
          </p>
        ) : (
          <p className="px-2 py-1.5 text-xs text-muted">Première fois : pas encore de stats</p>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={onAdd}>
          <ListPlus /> Ajouter un exercice
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onChange}>
          <Replace /> Modifier l&apos;exercice
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={onShowInfo}>
          <Info /> Infos sur l&apos;exercice
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => (noteRequested.current = true)}>
          <StickyNote /> {hasNote ? "Modifier ma note" : "Ajouter une note"}
        </DropdownMenuItem>
        {/* The session stays running: the island brings the user back to it. */}
        <DropdownMenuItem asChild>
          <Link href="/feedback?page=active-session">
            <Lightbulb /> Suggérer une amélioration
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {onResetToTemplate && (
          <DropdownMenuItem onSelect={onResetToTemplate}>
            <RotateCcw /> Revenir à la séance type
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          disabled={!onRemove}
          onSelect={() => onRemove?.()}
          className="text-red-600 focus:text-red-600"
        >
          <Trash2 className="text-red-600" /> Retirer de la séance
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** How recent a set must be for its « Record » pill to animate in. */
const RECORD_ANIMATION_WINDOW_MS = 15_000;

/**
 * « Record » next to a set's load. It pops in once, when the set has just
 * been logged; reopening the session shows it still.
 */
function RecordPill({ loggedAt }: { loggedAt: string }) {
  const [fresh] = useState(() => Date.now() - new Date(loggedAt).getTime() < RECORD_ANIMATION_WINDOW_MS);
  return (
    <span
      className={clsx(
        "relative inline-flex shrink-0 items-center gap-1 overflow-hidden rounded-pill bg-accent px-2 py-0.5 text-[10px] font-semibold text-accent-foreground",
        fresh && "animate-record-pop"
      )}
    >
      <Trophy className="h-3 w-3" aria-hidden />
      Record
      {fresh && (
        <span
          aria-hidden
          className="animate-record-shine pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/60 to-transparent"
        />
      )}
    </span>
  );
}

/** Set number as a small badge: tinted once logged, neutral while upcoming. */
function SetNumber({ n, upcoming = false }: { n: number; upcoming?: boolean }) {
  return (
    <span
      className={clsx(
        "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-md px-1 text-xs font-semibold tabular-nums",
        upcoming ? "bg-border text-muted" : "bg-accent-100 text-accent-700"
      )}
    >
      {n}
    </span>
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
  record = false,
  onRemoveSet,
  onRemoveStep,
  onAddStep,
}: {
  group: SetGroup<LocalSetLog>;
  /** This set beat the exercise's load record: shows the « Record » pill. */
  record?: boolean;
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

  if (s.durationSec != null) {
    return (
      <li className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2 text-sm">
        <span className="flex items-center gap-2 tabular-nums">
          <SetNumber n={s.setNumber} />
          {durationLabel(s)}
        </span>
        {removeSetButton}
      </li>
    );
  }

  if (group.setType !== "drop") {
    return (
      <li className="flex items-center justify-between rounded-lg border border-border bg-surface px-3 py-2 text-sm">
        <span className="flex items-center gap-2">
          <SetNumber n={s.setNumber} />
          {formatStepLoad(s)}
          {record && <RecordPill loggedAt={s.createdAt} />}
          {/* RPE hidden for now: {s.rpe != null && <> · RPE {s.rpe}</>} */}
        </span>
        <span className="flex items-center gap-2">
          {addStepButton}
          {removeSetButton}
        </span>
      </li>
    );
  }

  return (
    <li className="rounded-lg border border-border bg-surface px-3 py-2 text-sm">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2">
          <SetNumber n={s.setNumber} />
          <span className="rounded-pill bg-accent-100 px-2 py-0.5 text-[10px] font-semibold text-accent-700">
            {SET_TYPE_LABELS.drop}
          </span>
          {record && <RecordPill loggedAt={s.createdAt} />}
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
      <Stepper size="sm" label={`Reps${suffix}`} value={reps} onChange={onReps} step={1} half />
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
          half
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
            half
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
