"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { CornerDownLeft, Play, Square, X } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { Stepper } from "@/components/ui/Stepper";
import { localDb, type LocalSetLog } from "@/lib/offline/db";
import { logSetGroup, updateSet } from "@/lib/offline/writes";
import { durationDefaults } from "@/lib/prefill";
import { startRest } from "@/lib/restTimer";
import { useChrono } from "@/lib/chrono";
import { enterLogsSet } from "@/lib/deskSession";
import {
  formatDuration,
  formatDurationSet,
  HOLD_DEFAULT_SEC,
  MAX_DISTANCE_KM,
  MAX_DURATION_SEC,
  parseDuration,
} from "@/lib/trackMode";
import { useToast } from "@/components/system/ToastProvider";
import type { SessionExerciseItem } from "./ActiveSession";
import type { FooterSecondary } from "./SetLogger";

/** ± on the duration: a minute for cardio lengths, 5 s for a hold. */
export function durationStep(seconds: number): number {
  return seconds >= 300 ? 60 : 5;
}

const formatKm = (km: number) => km.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

/**
 * The composer of a duration exercise (cardio, planks): the time, typed or
 * timed with the chrono, and an optional distance. Logs a plain set with no
 * reps or weight.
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
  /** Desk: Enter logs the set. */
  keyboard: boolean;
}) {
  const showToast = useToast();
  const chrono = useChrono(item.id);
  const [duration, setDuration] = useState(HOLD_DEFAULT_SEC);
  const [distance, setDistance] = useState<number | null>(null);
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
    setDistance(d.distanceKm);
    setPrefilledFor(prefillKey);
  }

  function toggleChrono() {
    if (!chrono.running) {
      chrono.start();
      return;
    }
    const done = chrono.stop();
    if (done > 0) setDuration(done);
  }

  async function handleLog() {
    // Logging while it runs counts the time so far.
    let seconds = duration;
    if (chrono.running) {
      const done = chrono.stop();
      if (done > 0) seconds = done;
    }
    await logSetGroup({
      workoutId,
      workoutExerciseId: item.id,
      setType: "normal",
      unilateral: false,
      steps: [
        {
          reps: null,
          weight: null,
          rpe: null,
          repsRight: null,
          weightRight: null,
          durationSec: seconds,
          distanceKm: distance != null && distance > 0 ? distance : null,
        },
      ],
    });
    showToast("Série enregistrée");
    startRest(userRestSeconds, `/workouts/${workoutId}/active`);
  }

  const logRef = useRef(handleLog);
  useEffect(() => {
    logRef.current = handleLog;
  });
  useEffect(() => {
    if (!desk || !keyboard) return;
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
  }, [desk, keyboard]);

  return (
    <div className={desk ? "rounded-2xl bg-surface p-4" : "rounded-2xl border border-border bg-surface p-4 shadow-lg"}>
      <div className="grid grid-cols-2 items-end gap-2">
        {chrono.running ? (
          <div className="w-full min-w-0 text-center" aria-live="off">
            <p className="text-xs font-medium text-muted">Chrono</p>
            <p className="mt-1 flex h-11 items-center justify-center font-heading text-2xl font-bold tabular-nums text-accent">
              {formatDuration(chrono.seconds)}
            </p>
          </div>
        ) : (
          <Stepper
            label="Durée"
            value={duration}
            onChange={(v) => setDuration(Math.max(1, v))}
            step={durationStep(duration)}
            min={1}
            max={MAX_DURATION_SEC}
            format={formatDuration}
            parse={parseDuration}
            unit="min:s"
          />
        )}
        <div className="flex flex-col items-stretch gap-1 pb-[18px]">
          <button
            type="button"
            onClick={toggleChrono}
            className={clsx(
              "flex h-11 items-center justify-center gap-2 rounded-full border text-sm font-semibold",
              chrono.running ? "border-accent bg-accent text-accent-foreground" : "border-border text-foreground"
            )}
          >
            {chrono.running ? (
              <>
                <Square className="h-4 w-4" /> Arrêter
              </>
            ) : (
              <>
                <Play className="h-4 w-4" /> Chrono
              </>
            )}
          </button>
        </div>
      </div>
      {chrono.running && (
        <button type="button" onClick={chrono.cancel} className="mt-1 w-full text-center text-xs text-muted underline">
          Annuler le chrono
        </button>
      )}

      <div className="mt-2">
        {distance == null ? (
          <button
            type="button"
            onClick={() => setDistance(1)}
            className="w-full rounded-lg border border-dashed border-border py-2 text-sm text-muted active:bg-border"
          >
            + Distance
          </button>
        ) : (
          <div className="grid grid-cols-2 items-end gap-2">
            <Stepper
              label="Distance"
              value={distance}
              onChange={setDistance}
              step={0.1}
              min={0}
              max={MAX_DISTANCE_KM}
              format={formatKm}
              unit="km"
            />
            <div className="flex pb-[18px]">
              <button
                type="button"
                onClick={() => setDistance(null)}
                className="flex h-11 w-full items-center justify-center gap-1 rounded-full text-sm text-muted active:bg-border"
              >
                <X className="h-4 w-4" /> Retirer
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4 flex gap-2">
        <button
          onClick={handleLog}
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
              footerSecondary.primary ? "bg-accent text-accent-foreground" : "bg-accent-100 text-accent-700"
            )}
          >
            {footerSecondary.label}
          </button>
        )}
      </div>
    </div>
  );
}

/** « Corriger la dernière série » of a duration exercise: its time and distance. */
export function EditLastDurationSet({ clientId }: { clientId: string }) {
  const set = useLiveQuery(() => localDb.setLogs.get(clientId), [clientId]);
  if (!set || set.durationSec == null) return null;
  const seconds = set.durationSec;
  return (
    <details className="mt-3 text-sm text-muted">
      <summary>Corriger la dernière série</summary>
      <div className="mt-2 flex gap-2">
        <Stepper
          label="Durée"
          value={seconds}
          onChange={(v) => updateSet(clientId, { durationSec: Math.max(1, v) })}
          step={durationStep(seconds)}
          min={1}
          max={MAX_DURATION_SEC}
          format={formatDuration}
          parse={parseDuration}
          unit="min:s"
        />
        <Stepper
          label="Distance"
          value={set.distanceKm ?? 0}
          onChange={(v) => updateSet(clientId, { distanceKm: v > 0 ? v : null })}
          step={0.1}
          min={0}
          max={MAX_DISTANCE_KM}
          format={formatKm}
          unit="km"
        />
      </div>
    </details>
  );
}

/** What a logged duration set shows: "20:00 · 3,2 km". */
export function durationLabel(set: Pick<LocalSetLog, "durationSec" | "distanceKm">): string {
  return formatDurationSet({ durationSec: set.durationSec ?? null, distanceKm: set.distanceKm ?? null });
}
