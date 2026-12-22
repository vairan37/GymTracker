/**
 * Back to the running session when the app is relaunched. Android (and iOS)
 * kill a backgrounded PWA to free memory, often mid-workout (music, camera);
 * opening it again then loads the manifest's start_url (/workouts), not the
 * session page it was on. The session page leaves its address here while it
 * is open and when the app goes to the background; finishing it clears it.
 * The island reads it too, to offer the way back from anywhere.
 */

const STORAGE_KEY = "gymtracker:activeSession";
/** The exercise on screen in the running session, to come back to it. */
const EXERCISE_KEY = "gymtracker:activeSessionExercise";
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
  return runningSessionHref(marker, now);
}

/** The running session's page, or null: none, or left too long ago. */
export function runningSessionHref(marker: Marker | null, now: number): string | null {
  if (!marker || now - marker.at > RESUME_WINDOW_MS || marker.at > now) return null;
  return marker.href;
}

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Changes of the marker, in this tab and in others (storage event). */
export function subscribeActiveSession(listener: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY || e.key === null) listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The raw marker (a string: a stable snapshot for useSyncExternalStore). */
export function rawActiveSession(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function markActiveSession(href: string) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ href, at: Date.now() } satisfies Marker));
  } catch {
    // Storage full or blocked: no resume, nothing else breaks.
  }
  emit();
}

export function clearActiveSession() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(EXERCISE_KEY);
  } catch {
    // ignore
  }
  emit();
}

export function readActiveSessionMarker(): Marker | null {
  try {
    return readMarker(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

/**
 * Where the session page opens: the exercise last shown in this session, so
 * « Reprendre » (or a relaunch) comes back to it instead of the first one.
 *
 * @param raw - The stored memory, as {@link rawActiveSessionExercise} reads it.
 * @param workoutId - The session being opened.
 * @param exerciseIds - Its exercises' ids, in order.
 * @returns The index to show; 0 for another session or an exercise that is gone.
 */
export function restoredExerciseIndex(raw: string | null, workoutId: string, exerciseIds: string[]): number {
  if (!raw) return 0;
  try {
    const m = JSON.parse(raw) as { workoutId?: unknown; exerciseId?: unknown };
    if (m.workoutId !== workoutId || typeof m.exerciseId !== "string") return 0;
    return Math.max(0, exerciseIds.indexOf(m.exerciseId));
  } catch {
    return 0;
  }
}

export function rawActiveSessionExercise(): string | null {
  try {
    return localStorage.getItem(EXERCISE_KEY);
  } catch {
    return null;
  }
}

export function rememberActiveSessionExercise(workoutId: string, exerciseId: string) {
  try {
    localStorage.setItem(EXERCISE_KEY, JSON.stringify({ workoutId, exerciseId }));
  } catch {
    // Storage full or blocked: the session reopens on its first exercise.
  }
}
