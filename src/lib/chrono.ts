"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { MAX_DURATION_SEC } from "./trackMode";

/**
 * The stopwatch of a duration set (cardio, planks). One per device, kept in
 * localStorage as a start timestamp, like the rest timer: it keeps running
 * through navigation, a reload or the app in the background, the time being
 * always recomputed from the clock.
 */
export type Chrono = {
  /** The workout exercise it times. */
  key: string;
  /** Epoch ms when it was started. */
  startedAt: number;
};

const STORAGE_KEY = "gymtracker:chrono";

/** Whole seconds since the start, capped at the longest set. */
export function elapsedSec(chrono: Chrono, now: number): number {
  return Math.min(MAX_DURATION_SEC, Math.max(0, Math.floor((now - chrono.startedAt) / 1000)));
}

/** Reads a stored chrono; anything malformed is none. */
export function parseChrono(raw: string | null): Chrono | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === "object" &&
      value !== null &&
      typeof (value as Chrono).key === "string" &&
      typeof (value as Chrono).startedAt === "number"
    ) {
      return { key: (value as Chrono).key, startedAt: (value as Chrono).startedAt };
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
 * The chrono of one workout exercise: whether it runs, the seconds so far
 * (ticking each second), and start / stop. stop() returns the time done.
 * Starting it on another exercise replaces the one running there.
 */
export function useChrono(key: string) {
  const chrono = useSyncExternalStore(subscribe, read, () => null);
  const running = chrono?.key === key ? chrono : null;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!running) return;
    // A stale `now` before the first tick reads as 0 s (elapsedSec floors at 0).
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  return {
    running: running != null,
    seconds: running ? elapsedSec(running, now) : 0,
    start: () => write({ key, startedAt: Date.now() }),
    stop: (): number => {
      const current = read();
      if (!current || current.key !== key) return 0;
      write(null);
      return elapsedSec(current, Date.now());
    },
    cancel: () => {
      if (read()?.key === key) write(null);
    },
  };
}
