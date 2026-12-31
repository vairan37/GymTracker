"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { MAX_DURATION_SEC } from "./trackMode";

/**
 * The stopwatch of a duration set (cardio, planks). One per device, kept in
 * localStorage as a start timestamp, like the rest timer: it keeps running
 * through navigation, a reload or the app in the background, the time being
 * always recomputed from the clock. Pausing keeps the time done so far.
 */
export type Chrono = {
  /** The workout exercise it times. */
  key: string;
  /** Epoch ms when it was started or last resumed, null while paused. */
  startedAt: number | null;
  /** Ms counted before the last pause. */
  doneMs: number;
};

const STORAGE_KEY = "gymtracker:chrono";

function elapsedMs(chrono: Chrono, now: number): number {
  return chrono.doneMs + (chrono.startedAt == null ? 0 : Math.max(0, now - chrono.startedAt));
}

/** Whole seconds timed, pauses left out, capped at the longest set. */
export function elapsedSec(chrono: Chrono, now: number): number {
  return Math.min(MAX_DURATION_SEC, Math.floor(elapsedMs(chrono, now) / 1000));
}

export function pauseChrono(chrono: Chrono, now: number): Chrono {
  return { ...chrono, startedAt: null, doneMs: elapsedMs(chrono, now) };
}

export function resumeChrono(chrono: Chrono, now: number): Chrono {
  return chrono.startedAt == null ? { ...chrono, startedAt: now } : chrono;
}

/** How full the goal is (0 to 1), and the seconds past it once reached. */
export function goalProgress(seconds: number, goalSec: number | null): { ratio: number; overSec: number | null } {
  if (!goalSec) return { ratio: 0, overSec: null };
  return { ratio: Math.min(1, seconds / goalSec), overSec: seconds >= goalSec ? seconds - goalSec : null };
}

/** Whether the goal was reached between two ticks, a few seconds ago at most. */
export function justReached(before: number, seconds: number, goalSec: number | null): boolean {
  return !!goalSec && before < goalSec && seconds >= goalSec && seconds - goalSec <= 3;
}

/** Reads a stored chrono; anything malformed is none. */
export function parseChrono(raw: string | null): Chrono | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    // doneMs is missing from a chrono stored before the pause existed.
    const { key, startedAt, doneMs = 0 } = value as Record<string, unknown>;
    if (
      typeof key === "string" &&
      (startedAt === null || typeof startedAt === "number") &&
      typeof doneMs === "number"
    ) {
      return { key, startedAt, doneMs };
    }
  } catch {
    // Not JSON: none.
  }
  return null;
}

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cached: Chrono | null = null;

function read(): Chrono | null {
  const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(STORAGE_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = parseChrono(raw);
  }
  return cached;
}

function write(chrono: Chrono | null) {
  if (chrono) localStorage.setItem(STORAGE_KEY, JSON.stringify(chrono));
  else localStorage.removeItem(STORAGE_KEY);
  for (const l of listeners) l();
}

/** Forgets the chrono, whichever exercise it is on. */
export const clearChrono = () => write(null);

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => e.key === STORAGE_KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * The chrono of one workout exercise: idle, running or paused, the seconds so
 * far (ticking each second), and its controls. stop() clears it and returns
 * the time done. Starting it on another exercise replaces the one there.
 */
export function useChrono(key: string) {
  const stored = useSyncExternalStore(subscribe, read, () => null);
  const chrono = stored?.key === key ? stored : null;
  const running = chrono?.startedAt != null;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running) return;
    // A stale `now` before the first tick adds 0 s (elapsedMs floors at 0).
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  const current = () => {
    const c = read();
    return c?.key === key ? c : null;
  };

  return {
    status: chrono == null ? ("idle" as const) : running ? ("running" as const) : ("paused" as const),
    seconds: chrono ? elapsedSec(chrono, now) : 0,
    start: () => write({ key, startedAt: Date.now(), doneMs: 0 }),
    pause: () => {
      const c = current();
      if (c) write(pauseChrono(c, Date.now()));
    },
    resume: () => {
      const c = current();
      if (c) write(resumeChrono(c, Date.now()));
    },
    /** Under a second, nothing was timed: 0, and it carries on. */
    stop: (): number => {
      const c = current();
      const done = c ? elapsedSec(c, Date.now()) : 0;
      if (done > 0) write(null);
      return done;
    },
    reset: () => {
      if (current()) write(null);
    },
  };
}
