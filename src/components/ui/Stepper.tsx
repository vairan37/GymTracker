"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";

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
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(() => String(value));
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function clamp(v: number) {
    return Math.min(max, Math.max(min, Math.round(v * 100) / 100));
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
    setDraft(String(value));
    setEditing(true);
  }

  function commit() {
    const normalized = draft.replace(",", ".").trim();
    const n = Number(normalized);
    if (normalized !== "" && Number.isFinite(n)) {
      onChange(clamp(n));
    }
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
            inputMode="decimal"
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              else if (e.key === "Escape") {
                setDraft(String(value));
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
            {value}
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
