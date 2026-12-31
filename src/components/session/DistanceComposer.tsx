"use client";

import { useRef, useState } from "react";
import clsx from "clsx";
import { Check, CornerDownLeft, Plus, RotateCcw, Timer } from "lucide-react";
import type { LocalSetLog } from "@/lib/offline/db";
import { startRest, stopRest } from "@/lib/restTimer";
import { goalProgress, useChrono } from "@/lib/chrono";
import { formatDistance, formatDuration, formatKm, parseDistance, typeDistance } from "@/lib/trackMode";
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

/**
 * The composer of a distance exercise (treadmill, rowing…): the distance read
 * off the machine is typed in the middle of a ring that fills up to the
 * planned one. Left empty, the main button logs the planned distance; with
 * none planned (switched to distance during the session), it opens the keypad.
 * The chrono is there if wanted, the time stays optional. Between sets it shows
 * the set just logged, to correct.
 */
export function DistanceComposer({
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
  /** This session's last set of the exercise. */
  previous: LocalSetLog | null;
  footerSecondary?: FooterSecondary;
  userRestSeconds: number;
  desk: boolean;
  /** Desk: Enter presses the main button. */
  keyboard: boolean;
}) {
  const showToast = useToast();
  const chrono = useChrono(item.id);
  const timed = chrono.status !== "idle";
  const goal = item.plannedDistanceKm ?? null;
  const inputRef = useRef<HTMLInputElement>(null);

  // What is typed belongs to one set: logging it, or changing exercise, starts afresh.
  const setKey = `${item.id}:${item.exercise.id}:${setNumber}`;
  const [draft, setDraft] = useState({ key: setKey, text: "" });
  const text = draft.key === setKey ? draft.text : "";
  /** The set opened after a logged one, with the main button. */
  const [openedFor, setOpenedFor] = useState<string | null>(null);

  const logged =
    !timed && openedFor !== setKey && previous?.durationSec != null
      ? { ...previous, durationSec: previous.durationSec }
      : null;

  const typed = parseDistance(text);
  const km = logged ? (logged.distanceKm ?? 0) : (typed ?? 0);
  const { ratio, overSec: over } = goalProgress(km, goal);

  const { cardRef, surfaceRef, cornersRef, topRef } = useCardResize(logged ? "logged" : "entry");

  // A double tap would log the planned distance twice.
  const saving = useRef(false);

  async function handleMain() {
    if (logged) {
      setOpenedFor(setKey);
      return;
    }
    // Unreadable: nothing is logged, the box shows it.
    if (typed === undefined || saving.current) return;
    const distanceKm = typed ?? goal;
    if (distanceKm == null) {
      inputRef.current?.focus();
      return;
    }
    saving.current = true;
    const seconds = timed ? chrono.stop() : 0;
    // Under a second it carries on (see useChrono): not timed.
    if (timed && seconds === 0) chrono.reset();
    try {
      await logCardioSet(workoutId, item.id, { durationSec: seconds, distanceKm });
    } finally {
      saving.current = false;
    }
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
      <div ref={cornersRef} className="absolute inset-x-0 top-0 z-10">
        {timed && (
          <CornerButton side="left" label="Remettre le chrono à zéro" onClick={chrono.reset}>
            <RotateCcw className="h-5 w-5" />
          </CornerButton>
        )}
        {!timed && <SwitchModeButton workoutExerciseId={item.id} to="duration" />}
        {!timed && !logged && (
          <CornerButton
            side="right"
            label="Lancer le chrono"
            onClick={() => {
              // The rest is over: it must not buzz during the set.
              stopRest();
              chrono.start();
            }}
          >
            <Timer className="h-5 w-5" />
          </CornerButton>
        )}
      </div>

      <div ref={topRef} className="relative">
        <GoalRing ratio={!goal && km > 0 ? 1 : ratio} running={false} reached={!logged && over != null}>
          {logged ? (
            <>
              <Check key={logged.clientId} className="h-7 w-7 animate-record-pop text-accent" aria-hidden />
              <p className="font-heading text-5xl font-bold leading-none tabular-nums">
                {logged.distanceKm == null ? (
                  // Logged by time alone, before switching to distance.
                  formatDuration(logged.durationSec)
                ) : (
                  <>
                    {formatKm(km)}
                    <span className="ml-1 text-lg">km</span>
                  </>
                )}
              </p>
              <p className="text-center text-xs text-muted">Série {logged.setNumber} enregistrée</p>
            </>
          ) : (
            // The whole middle of the ring opens the keypad.
            <label className="flex h-full w-full cursor-text flex-col items-center justify-center gap-1">
              <input
                ref={inputRef}
                type="text"
                inputMode="decimal"
                enterKeyHint="done"
                autoComplete="off"
                aria-label={`Distance de la série ${setNumber}, en km`}
                aria-invalid={typed === undefined}
                placeholder="0"
                // Opened with the main button: straight to typing.
                autoFocus={openedFor === setKey}
                value={text}
                onChange={(e) => setDraft({ key: setKey, text: typeDistance(e.target.value, text) })}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                className={clsx(
                  // No caret, it would cut through the digits: the 0 turns to the accent and pulses, the unit follows.
                  "peer caret-transparent focus:placeholder:text-accent motion-safe:placeholder-shown:focus:animate-pulse",
                  "w-full bg-transparent text-center font-heading text-5xl font-bold leading-none tabular-nums outline-none placeholder:text-muted",
                  typed === undefined ? "text-muted" : "text-accent"
                )}
              />
              <span className="text-sm font-semibold text-muted transition-colors peer-focus:text-accent">km</span>
              <span className={clsx("text-center text-xs", over != null ? "font-semibold text-accent-700" : "text-muted")}>
                {over == null
                  ? goal != null && `Objectif ${formatDistance(goal)}`
                  : `Objectif atteint${over >= 0.01 ? ` +${formatDistance(over)}` : ""}`}
              </span>
              {timed && (
                <span
                  role="timer"
                  aria-label="Chrono"
                  className="mt-1 flex animate-chrono-pop items-center gap-1 rounded-pill bg-background px-2.5 py-0.5 font-heading text-sm font-bold tabular-nums"
                >
                  <Timer className="h-3.5 w-3.5 text-accent" aria-hidden />
                  {formatDuration(chrono.seconds)}
                </span>
              )}
            </label>
          )}
        </GoalRing>
      </div>

      {logged && (
        <div key={logged.clientId} className="relative mt-4 animate-chrono-rise">
          <LoggedSetFields set={logged} />
        </div>
      )}

      <div className="relative mt-4 flex gap-2">
        {timed && <PauseButton chrono={chrono} />}
        <button
          onClick={handleMain}
          className={clsx(
            "flex-1 rounded-full py-4 text-lg font-semibold active:scale-[0.98] transition duration-200",
            // Every planned set done: moving on is the main button, one more set the other.
            logged && footerSecondary ? "bg-accent-100 text-accent-700" : "bg-accent text-accent-foreground"
          )}
        >
          {/* Keyed: the new label fades in over the button, which stays put. */}
          <span
            key={logged ? "next" : typed === null && goal != null ? "goal" : "typed"}
            className="inline-block animate-island-content"
          >
            {logged ? (
              <>
                <Plus className="mr-1 inline h-5 w-5 align-[-3px]" />
                Série {setNumber}
              </>
            ) : typed === null && goal != null ? (
              `Valider ${formatDistance(goal)}`
            ) : (
              `Valider la série ${setNumber}`
            )}
            {desk && <CornerDownLeft className="ml-2 inline h-5 w-5 align-[-3px]" />}
          </span>
        </button>
        {logged && footerSecondary && <NextButton {...footerSecondary} />}
      </div>
    </div>
  );
}
