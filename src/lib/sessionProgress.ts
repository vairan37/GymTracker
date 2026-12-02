"use client";

import { useSyncExternalStore } from "react";

/**
 * Progress of the running session, published by the session page and shown
 * as beads in the dynamic island (which lives in the root layout, so it
 * can't get it through props).
 */
export type BeadState = "todo" | "started" | "done";

export type Bead = { id: string; name: string; state: BeadState };

export type SessionProgress = {
  /** Page of the session: beads only show there. */
  href: string;
  beads: Bead[];
  selected: number;
  onSelect: (index: number) => void;
};

/** Grey until a set is logged, started until every planned set is in. */
export function beadState(done: number, planned: number): BeadState {
  if (done <= 0) return "todo";
  return done >= planned ? "done" : "started";
}

let current: SessionProgress | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSessionProgress(): SessionProgress | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null
  );
}

export function publishSessionProgress(progress: SessionProgress | null) {
  current = progress;
  listeners.forEach((l) => l());
}
