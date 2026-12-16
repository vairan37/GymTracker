/**
 * Back to the running session when the app is relaunched. Android (and iOS)
 * kill a backgrounded PWA to free memory, often mid-workout (music, camera);
 * opening it again then loads the manifest's start_url (/workouts), not the
 * session page it was on. The session page leaves its address here while it
 * is open and when the app goes to the background; finishing it clears it.
 */

const STORAGE_KEY = "gymtracker:activeSession";
/** Past this long without the session on screen, it is over: no resume. */
export const RESUME_WINDOW_MS = 3 * 60 * 60 * 1000;
/** The manifest's start_url, what a relaunch loads. */
const START_URL = "/workouts";

type Marker = { href: string; at: number };

export function readMarker(raw: string | null): Marker | null {
  if (!raw) return null;
  try {
    const m = JSON.parse(raw) as Partial<Marker>;
    if (typeof m.href !== "string" || !m.href.startsWith("/workouts/") || typeof m.at !== "number") return null;
    return { href: m.href, at: m.at };
  } catch {
    return null;
  }
}

/** The session page to go back to, or null. */
export function resumeTarget({
  marker,
  now,
  pathname,
  search,
  launched,
}: {
  marker: Marker | null;
  now: number;
  pathname: string;
  search: string;
  /** A fresh start of the installed app (not a link, a reload or back/forward). */
  launched: boolean;
}): string | null {
  if (!launched || !marker) return null;
  if (pathname !== START_URL || search) return null;
  if (now - marker.at > RESUME_WINDOW_MS || marker.at > now) return null;
  return marker.href;
}

export function markActiveSession(href: string) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ href, at: Date.now() } satisfies Marker));
  } catch {
    // Storage full or blocked: no resume, nothing else breaks.
  }
}

export function clearActiveSession() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function readActiveSessionMarker(): Marker | null {
  try {
    return readMarker(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}
