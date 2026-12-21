"use client";

import { useSyncExternalStore } from "react";
import { rawActiveSession, readMarker, runningSessionHref, subscribeActiveSession } from "./resumeSession";

// A string or null, compared by value: a stable snapshot while nothing changes.
const snapshot = () => runningSessionHref(readMarker(rawActiveSession()), Date.now());

/** The page of the session in progress (not finished yet), or null. */
export function useRunningSessionHref(): string | null {
  return useSyncExternalStore(subscribeActiveSession, snapshot, () => null);
}
