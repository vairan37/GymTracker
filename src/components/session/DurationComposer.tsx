"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Check, CornerDownLeft, Pencil, Play, RotateCcw, Timer } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { Stepper } from "@/components/ui/Stepper";
import { localDb, type LocalSetLog } from "@/lib/offline/db";
import { durationDefaults } from "@/lib/prefill";
import { startRest, stopRest } from "@/lib/restTimer";
import { goalProgress, justReached, useChrono } from "@/lib/chrono";
import {
  formatDuration,
  formatDurationSet,
  HOLD_DEFAULT_SEC,
  MAX_DURATION_SEC,
  parseDuration,
} from "@/lib/trackMode";
import { useToast } from "@/components/system/ToastProvider";
import type { SessionExerciseItem } from "./ActiveSession";
import type { FooterSecondary } from "./SetLogger";
import {
  CornerButton,
  GoalRing,
  logCardioSet,
  LoggedSetFields,
  NextButton,
  PauseButton,
  SwitchModeButton,
  useCardResize,
  useEnterKey,
} from "./cardioParts";

/** ± on the duration: a minute for cardio lengths, 5 s for a hold. */
export function durationStep(seconds: number): number {
  return seconds >= 300 ? 60 : 5;
}

/**
 * The composer of a duration exercise (cardio, planks): a ring that fills up
 * to the planned time around the chrono (start, pause / resume, log), the time
 * typed by hand as the other way. Between sets it shows the set just logged,
 * to correct its time or add its distance, known only once it is done. Logs a
 * plain set with no reps or weight.
 */
export function DurationComposer({
  workoutId,
  item,
  setNumber,
  previous,
  footerSecondary,
  userRestSeconds,
  desk,
  keyboard,
}: {
  workoutId: string;
  item: SessionExerciseItem;
  setNumber: number;
  /** This session's last set of the exercise, the next one starts from it. */
  previous: LocalSetLog | null;
  footerSecondary?: FooterSecondary;
  userRestSeconds: number;
  desk: boolean;
  /** Desk: Enter presses the main button (start the chrono, log the set). */
  keyboard: boolean;
}) {
  const showToast = useToast();
  const chrono = useChrono(item.id);
  const [duration, setDuration] = useState(HOLD_DEFAULT_SEC);
  /** The exercise whose time is typed by hand rather than timed. */
  const [manualFor, setManualFor] = useState<string | null>(null);
  const [prefilledFor, setPrefilledFor] = useState<string | null>(null);

  // Re-prefill when the next set changes (logged, deleted, exercise swapped).
  const prefillKey = `${item.id}:${item.exercise.id}:${previous?.clientId ?? ""}:${setNumber}`;
  if (prefillKey !== prefilledFor) {
    const d = durationDefaults({
      setNumber,
      plannedDurationSec: item.plannedDurationSec,
      previous,
      history: item.lastTime,
      fallbackSec: HOLD_DEFAULT_SEC,
    });
    setDuration(d.durationSec);
    setPrefilledFor(prefillKey);
  }

  const timed = chrono.status !== "idle";
  // A chrono under way always shows, even one started before typing by hand.
  const manual = !timed && manualFor === item.id;

  const goal = item.plannedDurationSec ?? null;
  // Between two sets: the last one, until the next is started or typed.
  const logged = !timed && !manual && previous?.durationSec != null ? { ...previous, durationSec: previous.durationSec } : null;
  const shown = timed ? chrono.seconds : (logged?.durationSec ?? 0);
  const { ratio, overSec } = goalProgress(shown, goal);

  // Buzz once as the goal is reached, the chrono carries on.
  const secondsBefore = useRef(chrono.seconds);
  useEffect(() => {
    const before = secondsBefore.current;
    secondsBefore.current = chrono.seconds;
    if (chrono.status !== "running" || !justReached(before, chrono.seconds, goal)) return;
    try {
      navigator.vibrate?.([200, 100, 200]);
    } catch {
      // Not supported (iOS Safari): the full ring is enough.
    }
  }, [chrono.seconds, chrono.status, goal]);

  const { cardRef, surfaceRef, cornersRef, topRef } = useCardResize(manual ? "manual" : logged ? "logged" : "clock");

  async function handleMain() {
    if (!timed && !manual) {
      // The rest is over: it must not buzz during the set.
      stopRest();
      chrono.start();
      return;
    }
    // Logging while it runs counts the time so far.
    const seconds = timed ? chrono.stop() : duration;
    if (seconds <= 0) return;
    await logCardioSet(workoutId, item.id, { durationSec: seconds, distanceKm: null });
    // Back to the ring, on the set just logged.
    setManualFor(null);
    showToast("Série enregistrée");
    startRest(userRestSeconds, `/workouts/${workoutId}/active`);
  }

  useEnterKey(desk && keyboard, handleMain);

  return (
    <div ref={cardRef} className="relative p-4">
      {/* The card's own surface, apart so that it can grow without moving what it holds. */}
      <div
        ref={surfaceRef}
        className={clsx("absolute inset-0 rounded-2xl bg-surface", !desk && "border border-border shadow-lg")}
      />
      {/* The secondary actions sit in the top corners, clear of the ring. */}
      <div ref={cornersRef} className="absolute inset-x-0 top-0 z-10">
        {timed && (
          <CornerButton side="left" label="Remettre à zéro" onClick={chrono.reset}>
            <RotateCcw className="h-5 w-5" />
          </CornerButton>
        )}
        {!timed && <SwitchModeButton workoutExerciseId={item.id} to="distance" />}
        {!timed && (
          <CornerButton
            side="right"
            label={manual ? "Utiliser le chrono" : `Saisir le temps de la série ${setNumber}`}
            onClick={() => setManualFor(manual ? null : item.id)}
          >
            <span key={manual ? "chrono" : "type"} className="animate-chrono-pop">
              {manual ? <Timer className="h-5 w-5" /> : <Pencil className="h-5 w-5" />}
            </span>
          </CornerButton>
        )}
      </div>

      <div ref={topRef} className="relative">
        {manual ? (
          <div className="animate-chrono-rise">
            <DurationStepper value={duration} onChange={setDuration} />
          </div>
        ) : (
          <GoalRing
            ratio={logged && !goal ? 1 : ratio}
            running={chrono.status === "running"}
            reached={timed && overSec != null}
          >
            {logged && <Check key={logged.clientId} className="h-7 w-7 animate-record-pop text-accent" aria-hidden />}
            <p
              role={timed ? "timer" : undefined}
              aria-label={timed ? "Chrono" : undefined}
              className={clsx(
                "font-heading font-bold leading-none tabular-nums transition-colors duration-300",
                // An hour or more needs the room: "1:05:30".
                shown >= 3600 || (logged && !logged.durationSec) ? "text-4xl" : "text-5xl",
                chrono.status === "running" ? "text-accent" : timed || logged ? "text-foreground" : "text-muted"
              )}
            >
              {/* Logged by distance alone, before switching to time. */}
              {logged && !logged.durationSec ? formatDurationSet({ ...logged, distanceKm: logged.distanceKm ?? null }) : formatDuration(shown)}
            </p>
            <p className={clsx("text-center text-xs", timed && overSec != null ? "font-semibold text-accent-700" : "text-muted")}>
              {logged ? (
                `Série ${logged.setNumber} enregistrée`
              ) : timed && overSec != null ? (
                <>
                  Objectif atteint
                  {overSec > 0 && ` +${formatDuration(overSec)}`}
                </>
              ) : (
                goal != null && `Objectif ${formatDuration(goal)}`
              )}
            </p>
          </GoalRing>
        )}
      </div>

      {logged && (
        <div key={logged.clientId} className="relative mt-4 animate-chrono-rise">
          <LoggedSetFields set={logged} />
        </div>
      )}

      <div className="relative mt-4 flex gap-2">
        {timed && (
          <PauseButton chrono={chrono} />
        )}
        <button
          onClick={handleMain}
          className={clsx(
            "flex-1 rounded-full py-4 text-lg font-semibold active:scale-[0.98] transition duration-200",
            // Every planned set done: moving on is the main button, one more set the other.
            logged && footerSecondary ? "bg-accent-100 text-accent-700" : "bg-accent text-accent-foreground"
          )}
        >
          {/* Keyed: the new label fades in over the button, which stays put. */}
          <span key={timed || manual ? "log" : "start"} className="inline-block animate-island-content">
            {timed || manual ? (
              `Valider la série ${setNumber}`
            ) : (
              <>
                <Play className="mr-2 inline h-5 w-5 align-[-3px]" />
                {logged ? `Série ${setNumber}` : "Démarrer"}
              </>
            )}
            {desk && <CornerDownLeft className="ml-2 inline h-5 w-5 align-[-3px]" />}
          </span>
        </button>
        {logged && footerSecondary && (
          <NextButton {...footerSecondary} />
        )}
      </div>
    </div>
  );
}

function DurationStepper({ value, onChange }: { value: number; onChange: (seconds: number) => void }) {
  return (
    <Stepper
      label="Durée"
      value={value}
      onChange={(v) => onChange(Math.max(1, v))}
      step={durationStep(value)}
      min={1}
      max={MAX_DURATION_SEC}
      format={formatDuration}
      parse={parseDuration}
      unit="min:s"
    />
  );
}

/** « Corriger la dernière série » of a duration exercise: its time and distance. */
export function EditLastDurationSet({ clientId }: { clientId: string }) {
  const set = useLiveQuery(() => localDb.setLogs.get(clientId), [clientId]);
  if (!set || set.durationSec == null) return null;
  return (
    <details className="mt-3 text-sm text-muted">
      <summary>Corriger la dernière série</summary>
      <div className="mt-2">
        <LoggedSetFields set={{ ...set, durationSec: set.durationSec }} />
      </div>
    </details>
  );
}

/** What a logged duration set shows: "20:00 · 3,2 km". */
export function durationLabel(set: Pick<LocalSetLog, "durationSec" | "distanceKm">): string {
  return formatDurationSet({ durationSec: set.durationSec ?? null, distanceKm: set.distanceKm ?? null });
}
