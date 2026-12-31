/**
 * How an exercise of a workout is logged: "reps" (reps × weight, the default),
 * "duration" (a time per set, with an optional distance: cardio, planks) or
 * "distance" (a distance per set, with an optional time: treadmill, rowing).
 * Chosen per exercise in the workout editor.
 *
 * Both of the last two store a set with a durationSec that is not null, 0 when
 * a distance was not timed: that is what keeps it out of the reps × weight
 * figures everywhere.
 */
export const TRACK_MODES = ["reps", "duration", "distance"] as const;
export type TrackMode = (typeof TRACK_MODES)[number];

export const TRACK_MODE_LABELS: Record<TrackMode, string> = {
  reps: "Reps",
  duration: "Durée",
  distance: "Distance",
};

export function isTrackMode(value: unknown): value is TrackMode {
  return typeof value === "string" && (TRACK_MODES as readonly string[]).includes(value);
}

/** A stored value, read safely: anything unknown is "reps". */
export function parseTrackMode(value: unknown): TrackMode {
  return isTrackMode(value) ? value : "reps";
}

/** Longest duration a set can hold: 24 hours. */
export const MAX_DURATION_SEC = 24 * 60 * 60;
/** Longest distance a set can hold, in km. */
export const MAX_DISTANCE_KM = 1000;

/** What a new exercise of the catalogue's cardio category starts with: 1 × 20 min. */
export const CARDIO_DEFAULT = { plannedSets: 1, plannedDurationSec: 20 * 60 } as const;
/** A planned time when switching a reps exercise to duration (a plank, say). */
export const HOLD_DEFAULT_SEC = 45;
/** A planned distance when switching an exercise to distance. */
export const DISTANCE_DEFAULT_KM = 5;

/** The catalogue files cardio machines and moves under "cardio". */
export function isCardioExercise(exercise: { category?: string | null; bodyPart?: string | null }): boolean {
  return exercise.category === "cardio" || exercise.bodyPart === "cardio";
}

/** The mode and plan an exercise starts with when added to a workout. */
export function defaultPlanFor(exercise: { category?: string | null; bodyPart?: string | null }): {
  trackMode: TrackMode;
  plannedDurationSec: number | null;
  plannedSets?: number;
} {
  return isCardioExercise(exercise)
    ? { trackMode: "duration", ...CARDIO_DEFAULT }
    : { trackMode: "reps", plannedDurationSec: null };
}

/**
 * A duration as a clock: "0:45", "20:00", "1:05:30".
 *
 * @example formatDuration(1200) // "20:00"
 */
export function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/**
 * Reads what the user typed as a duration: "20" (minutes), "20:30",
 * "1:05:30", "20,5" (minutes). Null when it is not one.
 */
export function parseDuration(input: string): number | null {
  const text = input.trim().replace(",", ".");
  if (!text) return null;
  if (/^\d+(\.\d+)?$/.test(text)) {
    const sec = Math.round(Number(text) * 60);
    return sec <= MAX_DURATION_SEC ? sec : null;
  }
  const parts = text.split(":");
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  // Minutes and seconds after the first part stay under 60.
  if (nums.slice(1).some((n) => n >= 60)) return null;
  const sec = nums.reduce((total, n) => total * 60 + n, 0);
  return sec <= MAX_DURATION_SEC ? sec : null;
}

/** Reads a typed distance in km: null for none (empty or 0), undefined when it is not one. */
export function parseDistance(input: string): number | null | undefined {
  const text = input.replace(/\s/g, "").replace(/km$/i, "").replace(",", ".");
  if (!text) return null;
  if (!/^\d*\.?\d+$|^\d+\.$/.test(text)) return undefined;
  const km = Math.round(Number(text) * 100) / 100;
  if (km > MAX_DISTANCE_KM) return undefined;
  return km > 0 ? km : null;
}

/**
 * What a distance box shows after a keystroke or a paste: the new text while
 * it can still become a distance, else what it showed before. A computer's
 * keyboard types letters, the phone's keypad doesn't.
 */
export function typeDistance(next: string, previous: string): string {
  const text = next.replace(/\s/g, "").replace(/km$/i, "").replace(".", ",");
  if (!/^\d*(,\d{0,2})?$/.test(text)) return previous;
  return Number(text.replace(",", ".") || 0) > MAX_DISTANCE_KM ? previous : text;
}

/** The same for a time: digits, ":" and a decimal separator. */
export function typeDuration(next: string, previous: string): string {
  const text = next.trim();
  return /^[\d:.,]{0,8}$/.test(text) ? text : previous;
}

/** A total of time for stats: "40 s", "45 min", "2 h 05". */
export function formatMinutesTotal(totalSec: number): string {
  if (totalSec < 60) return `${Math.max(0, Math.round(totalSec))} s`;
  const min = Math.round(totalSec / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}

/** "3,2", French decimal comma, at most two decimals. */
export function formatKm(km: number): string {
  return (Math.round(km * 100) / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
}

/** "3,2 km". */
export function formatDistance(km: number): string {
  return `${formatKm(km)} km`;
}

/** What a duration or distance set shows: "20:00 · 3,2 km", "5 km" when it was not timed. */
export function formatDurationSet(set: { durationSec: number | null; distanceKm: number | null }): string {
  const parts = set.durationSec ? [formatDuration(set.durationSec)] : [];
  if (set.distanceKm != null && set.distanceKm > 0) parts.push(formatDistance(set.distanceKm));
  return parts.join(" · ") || "—";
}

/** A total of cardio: "45 min · 5 km", either alone when the other is missing, "" for none. */
export function formatCardioTotal(durationSec: number, distanceKm: number | null): string {
  return [durationSec > 0 && formatMinutesTotal(durationSec), distanceKm != null && distanceKm > 0 && formatDistance(distanceKm)]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The plan patch for switching an exercise of a workout to `mode`. Duration
 * keeps a planned time already set, else 20 min for cardio, 45 s otherwise
 * (a plank); distance likewise, else 5 km. Their sets are plain sets, never
 * drop sets.
 */
export function trackModePatch(
  current: { plannedDurationSec?: number | null; plannedDistanceKm?: number | null },
  exercise: { category?: string | null; bodyPart?: string | null },
  mode: TrackMode
): { trackMode: TrackMode; plannedDurationSec?: number; plannedDistanceKm?: number; plannedSetType?: "normal" } {
  if (mode === "reps") return { trackMode: "reps" };
  if (mode === "distance") {
    return {
      trackMode: "distance",
      plannedSetType: "normal",
      plannedDistanceKm: current.plannedDistanceKm ?? DISTANCE_DEFAULT_KM,
    };
  }
  return {
    trackMode: "duration",
    plannedSetType: "normal",
    plannedDurationSec:
      current.plannedDurationSec ?? (isCardioExercise(exercise) ? CARDIO_DEFAULT.plannedDurationSec : HOLD_DEFAULT_SEC),
  };
}
