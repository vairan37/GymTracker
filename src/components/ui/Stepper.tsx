"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { typeDuration } from "@/lib/trackMode";
import { readNumber, typeNumber } from "@/lib/typing";

// Long-press timing: first repeat after HOLD_DELAY_MS, then each tick speeds
// up by HOLD_ACCEL_MS down to HOLD_MIN_DELAY_MS.
const HOLD_DELAY_MS = 450;
const HOLD_MIN_DELAY_MS = 45;
const HOLD_ACCEL_MS = 40;

export function Stepper({
  label,
  value,
  onChange,
  step,
  min = 0,
  max = 999,
  unit,
  size = "md",
  integer = false,
  half = false,
  format,
  parse,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step: number;
  min?: number;
  max?: number;
  unit?: string;
  /** "sm": compact inline row (label kept for screen readers only, no unit line). */
  size?: "md" | "sm";
  /** Whole numbers only (seconds, cm). */
  integer?: boolean;
  /** Whole numbers and halves (reps: 8,5 when the ninth was not finished). */
  half?: boolean;
  /** How the value shows (a duration as "20:00"); a plain number by default. */
  format?: (value: number) => string;
  /** Reads a typed duration, null when it isn't one; a plain number by default. */
  parse?: (text: string) => number | null;
}) {
  const show = (v: number) => (format ? format(v) : String(v).replace(".", ","));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => show(value));
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const precision = integer ? 1 : half ? 2 : 100;
  function clamp(v: number) {
    return Math.min(max, Math.max(min, Math.round(v * precision) / precision));
  }

  function clearHold() {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
  }

  // Repeats from the value held at press-start, not the latest prop — avoids
  // drift from the async state round-trip on every tick.
  function startHold(direction: 1 | -1) {
    clearHold();
    const startValue = value;
    let ticks = 1;
    onChange(clamp(startValue + direction * step * ticks));
    let delay = HOLD_DELAY_MS;
    const tick = () => {
      ticks++;
      onChange(clamp(startValue + direction * step * ticks));
      delay = Math.max(HOLD_MIN_DELAY_MS, delay - HOLD_ACCEL_MS);
      holdTimer.current = setTimeout(tick, delay);
    };
    holdTimer.current = setTimeout(tick, delay);
  }

  useEffect(() => clearHold, []);

  function startEdit() {
    setDraft(show(value));
    setEditing(true);
  }

  function commit() {
    const n = parse ? parse(draft) : readNumber(draft);
    if (n != null) onChange(clamp(n));
    setEditing(false);
  }

  return (
    <div className="w-full min-w-0 flex-1">
      <p className={clsx("text-center text-xs font-medium text-muted", size === "sm" && "sr-only")}>{label}</p>
      <div className={clsx("flex items-center justify-center gap-0.5", size === "md" && "mt-1")}>
        <button
          type="button"
          aria-label={`Diminuer ${label}`}
          onPointerDown={() => startHold(-1)}
          onPointerUp={clearHold}
          onPointerLeave={clearHold}
          onPointerCancel={clearHold}
          className={clsx(
            "flex shrink-0 items-center justify-center rounded-full border border-border bg-surface active:bg-border",
            size === "sm" ? "h-9 w-9 text-lg" : "h-11 w-11 text-xl"
          )}
        >
          −
        </button>
        {editing ? (
          <input
            type="text"
            // A duration needs ":", which the decimal keypad lacks.
            inputMode={parse ? "text" : integer ? "numeric" : "decimal"}
            autoFocus
            value={draft}
            onChange={(e) =>
              setDraft(
                parse
                  ? typeDuration(e.target.value, draft)
                  : typeNumber(e.target.value, draft, { max, decimals: integer ? 0 : 2, half })
              )
            }
            onFocus={(e) => e.currentTarget.select()}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              else if (e.key === "Escape") {
                setDraft(show(value));
                setEditing(false);
              }
            }}
            style={{ fontSize: 16 }}
            className={clsx(
              "min-w-0 rounded-lg border border-accent bg-surface px-1 text-center font-semibold tabular-nums",
              size === "sm" ? "h-9 w-12" : "h-11 w-16"
            )}
          />
        ) : (
          <button
            type="button"
            onClick={startEdit}
            style={{ fontSize: 16 }}
            className={clsx(
              "flex min-w-0 items-center justify-center rounded-lg border border-border bg-surface px-1 font-semibold tabular-nums",
              size === "sm" ? "h-9 w-12" : "h-11 w-16"
            )}
          >
            {show(value)}
          </button>
        )}
        <button
          type="button"
          aria-label={`Augmenter ${label}`}
          onPointerDown={() => startHold(1)}
          onPointerUp={clearHold}
          onPointerLeave={clearHold}
          onPointerCancel={clearHold}
          className={clsx(
            "flex shrink-0 items-center justify-center rounded-full border border-border bg-surface active:bg-border",
            size === "sm" ? "h-9 w-9 text-lg" : "h-11 w-11 text-xl"
          )}
        >
          +
        </button>
      </div>
      {unit && size === "md" && <p className="mt-0.5 text-center text-[11px] text-muted">{unit}</p>}
    </div>
  );
}
