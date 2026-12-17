"use client";

import { useSyncExternalStore } from "react";
import { syncRestPush } from "./push";

/**
 * Rest timer started after a logged set. One per device, kept in
 * localStorage as an end timestamp so it survives navigation, a reload or
 * the app going to the background: the remaining time is always recomputed
 * from the clock, never counted down.
 */
export type RestTimer = {
  /** Epoch ms when the rest is over. */
  endAt: number;
  /** Full length in ms, for the progress ring (grows with +15 s). */
  duration: number;
  /** Page of the session that started it, to get back to from elsewhere. */
  href?: string;
};

const STORAGE_KEY = "gymtracker:restTimer";
export const REST_ADJUST_MS = 15_000;

// ---------------------------------------------------------------------------
// Pure helpers
// ---------------------------------------------------------------------------

export function remainingMs(timer: RestTimer, now: number): number {
  return Math.max(0, timer.endAt - now);
}

/** Share of the rest already elapsed, 0 → 1. */
export function progress(timer: RestTimer, now: number): number {
  if (timer.duration <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - remainingMs(timer, now) / timer.duration));
}

/** "1:30", "0:05" — seconds rounded up so 0:00 only shows once it's over. */
export function formatRest(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** +/- 15 s on a running timer; never below "now", the ring stays consistent. */
export function adjust(timer: RestTimer, deltaMs: number, now: number): RestTimer | null {
  const remaining = remainingMs(timer, now) + deltaMs;
  if (remaining <= 0) return null;
  return { ...timer, endAt: now + remaining, duration: Math.max(timer.duration + deltaMs, remaining) };
}

/** Settings label: 0 means off. */
export function formatRestSetting(seconds: number): string {
  if (seconds <= 0) return "Désactivé";
  return formatRest(seconds * 1000);
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

let current: RestTimer | null | undefined; // undefined = not read from storage yet
const listeners = new Set<() => void>();

function read(): RestTimer | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const t: unknown = JSON.parse(raw);
    if (typeof t !== "object" || t === null || !("endAt" in t) || !("duration" in t)) return null;
    if (typeof t.endAt !== "number" || typeof t.duration !== "number") return null;
    const href = "href" in t ? t.href : undefined;
    // Only ever an in-app path, never something to navigate off-site with.
    return { endAt: t.endAt, duration: t.duration, href: typeof href === "string" && href.startsWith("/") ? href : undefined };
  } catch {
    return null;
  }
}

function write(timer: RestTimer | null) {
  current = timer;
  try {
    if (timer) localStorage.setItem(STORAGE_KEY, JSON.stringify(timer));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage blocked: the timer still runs for this page's lifetime.
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Another tab started or stopped a timer.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== STORAGE_KEY) return;
    current = read();
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function getSnapshot(): RestTimer | null {
  if (current === undefined) current = read();
  return current;
}

export function useRestTimer(): RestTimer | null {
  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}

export function startRest(seconds: number, href?: string) {
  if (seconds <= 0) return;
  const duration = seconds * 1000;
  const timer = { endAt: Date.now() + duration, duration, href };
  write(timer);
  void syncRestPush(timer);
}

export function adjustRest(deltaMs: number) {
  const timer = getSnapshot();
  if (!timer) return;
  const next = adjust(timer, deltaMs, Date.now());
  write(next);
  void syncRestPush(next);
}

/** Skip, or session over: also drops the pending notification. */
export function stopRest() {
  const had = getSnapshot() !== null;
  write(null);
  if (had) void syncRestPush(null);
}
