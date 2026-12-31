"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Pause, Play } from "lucide-react";
import type { useChrono } from "@/lib/chrono";
import { enterLogsSet } from "@/lib/deskSession";
import type { LocalSetLog } from "@/lib/offline/db";
import { logSetGroup, setSessionTrackMode, updateSet } from "@/lib/offline/writes";
import { formatDuration, formatKm, parseDistance, parseDuration, typeDistance, typeDuration } from "@/lib/trackMode";
import type { FooterSecondary } from "./SetLogger";

/** What the duration and distance composers share: the ring, its buttons, the logged set's boxes. */

/** Logs a set of a time and / or a distance: a plain set with no reps or weight. */
export function logCardioSet(
  workoutId: string,
  workoutExerciseId: string,
  { durationSec, distanceKm }: { durationSec: number; distanceKm: number | null }
) {
  return logSetGroup({
    workoutId,
    workoutExerciseId,
    setType: "normal",
    unilateral: false,
    steps: [
      { reps: null, weight: null, rpe: null, repsRight: null, weightRight: null, durationSec, distanceKm },
    ],
  });
}

/** Desk: Enter, on the page itself, presses the main button. */
export function useEnterKey(enabled: boolean, onEnter: () => void) {
  const handler = useRef(onEnter);
  useEffect(() => {
    handler.current = onEnter;
  });
  useEffect(() => {
    if (!enabled) return;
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
      handler.current();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}

export function PauseButton({ chrono }: { chrono: ReturnType<typeof useChrono> }) {
  const running = chrono.status === "running";
  return (
    <button
      type="button"
      aria-label={running ? "Pause" : "Reprendre"}
      onClick={running ? chrono.pause : chrono.resume}
      className="flex h-15 w-15 shrink-0 items-center justify-center rounded-full bg-accent-100 text-accent-700 animate-chrono-pop active:scale-95 transition-transform"
    >
      {/* Keyed: the icon pops at each switch. */}
      <span key={chrono.status} className="animate-chrono-pop">
        {running ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6" />}
      </span>
    </button>
  );
}

/** Every planned set done: on to the next exercise, or the end. */
export function NextButton({ label, onClick }: FooterSecondary) {
  return (
    <button
      onClick={onClick}
      className="flex-1 animate-chrono-pop rounded-full bg-accent py-4 text-lg font-semibold text-accent-foreground active:scale-[0.98] transition-transform"
    >
      {label}
    </button>
  );
}

const RING_RADIUS = 46;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

const RESIZE_MS = 280;

/**
 * The card is pinned by its bottom, so what it shows changing size would make
 * its top jump. Each time `view` changes, slides its surface and its top part
 * from where they were. Its real height changes at once: the page, which
 * leaves that much room under the set list, is laid out a single time.
 */
export function useCardResize(view: string) {
  const cardRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const cornersRef = useRef<HTMLDivElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const height = useRef<number | null>(null);

  // Reports after layout, so the effect below still reads the previous height.
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      height.current = el.offsetHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el || height.current == null) return;
    const delta = el.offsetHeight - height.current;
    if (delta === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timing = { duration: RESIZE_MS, easing: "cubic-bezier(0.2, 0, 0, 1)" };
    surfaceRef.current?.animate([{ top: `${delta}px` }, { top: "0px" }], timing);
    for (const part of [cornersRef.current, topRef.current]) {
      part?.animate([{ transform: `translateY(${delta}px)` }, { transform: "none" }], timing);
    }
  }, [view]);

  return { cardRef, surfaceRef, cornersRef, topRef };
}

/** The ring around the time, filled clockwise up to the goal. */
export function GoalRing({
  ratio,
  running,
  reached,
  children,
}: {
  ratio: number;
  running: boolean;
  /** The goal is reached: one halo goes out from the ring. */
  reached: boolean;
  children: React.ReactNode;
}) {
  return (
    // Shrinks on short screens, where the set list needs the room.
    <div className="relative mx-auto aspect-square w-[clamp(11rem,30dvh,16rem)]">
      {reached && <span className="absolute inset-0 animate-chrono-halo rounded-full border-4 border-accent" aria-hidden />}
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={RING_RADIUS} fill="none" strokeWidth="5" className="stroke-neutral-200" />
        <circle
          cx="50"
          cy="50"
          r={RING_RADIUS}
          fill="none"
          strokeWidth="5"
          strokeDasharray={RING_LENGTH}
          strokeDashoffset={RING_LENGTH * (1 - ratio)}
          // Running, each second glides into the next; else it sweeps to its place.
          style={{ transition: `stroke-dashoffset ${running ? "1s linear" : "500ms cubic-bezier(0.2, 0, 0, 1)"}` }}
          className="animate-chrono-ring stroke-accent motion-reduce:transition-none!"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6">{children}</div>
    </div>
  );
}

/** A small round button in a top corner of the card. */
export function CornerButton({
  side,
  label,
  onClick,
  children,
}: {
  side: "left" | "right";
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={clsx(
        "absolute top-3 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-background text-foreground animate-chrono-pop transition-transform active:scale-95 active:bg-border",
        side === "left" ? "left-3" : "right-3"
      )}
    >
      {children}
    </button>
  );
}

/** Top left: logs the exercise by distance rather than time, or back, for this session only. */
export function SwitchModeButton({ workoutExerciseId, to }: { workoutExerciseId: string; to: "duration" | "distance" }) {
  return (
    <CornerButton
      side="left"
      label={to === "distance" ? "Passer en distance pour cette séance" : "Passer en durée pour cette séance"}
      onClick={() => void setSessionTrackMode(workoutExerciseId, to)}
    >
      <span className="text-sm font-semibold">{to === "distance" ? "km" : "min"}</span>
    </CornerButton>
  );
}

/** The time and distance of a logged set, each typed straight into its box. */
export function LoggedSetFields({ set }: { set: Pick<LocalSetLog, "clientId" | "distanceKm"> & { durationSec: number } }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Field
        key={`time-${set.clientId}`}
        label="Temps"
        value={set.durationSec > 0 ? formatDuration(set.durationSec) : ""}
        onCommit={(text) => {
          // Emptied, a set with a distance is simply not timed (0, see trackMode.ts).
          const seconds = !text.trim() && set.distanceKm ? 0 : parseDuration(text);
          if (seconds || (seconds === 0 && set.distanceKm)) void updateSet(set.clientId, { durationSec: seconds });
        }}
      />
      <Field
        key={`distance-${set.clientId}`}
        label="Distance"
        value={set.distanceKm == null ? "" : formatKm(set.distanceKm)}
        unit="km"
        decimal
        onCommit={(text) => {
          // Emptied, the set has no distance, unless that is all it holds;
          // anything unreadable changes nothing.
          const km = parseDistance(text);
          if (km !== undefined && (km !== null || set.durationSec > 0)) void updateSet(set.clientId, { distanceKm: km });
        }}
      />
    </div>
  );
}

/** A labelled box to type in. Saves when left or on Enter, Escape gives up. */
function Field({
  label,
  value,
  unit,
  decimal = false,
  onCommit,
}: {
  label: string;
  value: string;
  unit?: string;
  /** Digits only: the decimal keypad. A time needs ":", which it lacks. */
  decimal?: boolean;
  onCommit: (text: string) => void;
}) {
  // Null while not being typed in: shows the stored value.
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  return (
    <label className="flex min-w-0 cursor-text flex-col rounded-xl border border-border bg-background px-3 py-2 focus-within:border-accent">
      <span className="text-xs text-muted">{label}</span>
      <span className="flex items-baseline gap-1">
        <input
          type="text"
          inputMode={decimal ? "decimal" : "text"}
          autoComplete="off"
          // The label alone, without the unit.
          aria-label={label}
          enterKeyHint="done"
          placeholder="–"
          value={draft ?? value}
          onFocus={(e) => {
            cancelled.current = false;
            setDraft(value);
            e.currentTarget.select();
          }}
          onChange={(e) => setDraft((decimal ? typeDistance : typeDuration)(e.target.value, draft ?? value))}
          onBlur={() => {
            if (!cancelled.current && draft != null && draft !== value) onCommit(draft);
            setDraft(null);
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" && e.key !== "Escape") return;
            cancelled.current = e.key === "Escape";
            e.currentTarget.blur();
          }}
          className="h-8 w-full min-w-0 bg-transparent font-heading text-xl font-bold tabular-nums outline-none placeholder:text-muted"
        />
        {unit && <span className="text-sm text-muted">{unit}</span>}
      </span>
    </label>
  );
}
