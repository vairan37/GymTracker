import type { SessionSummary } from "./aggregate";
import type { CardioRow } from "./dataset";

/**
 * Stats of duration sets (cardio, planks), kept apart from every
 * reps × weight figure: they come from toCardioRows, never from StatRow.
 */

/** One session of a duration exercise: its time and distance added up. */
export type CardioSession = {
  workoutId: string;
  name: string;
  day: Date;
  sets: number;
  durationSec: number;
  /** Null when no set of the session had a distance. */
  distanceKm: number | null;
};

/** One duration exercise over some rows. */
export type CardioExercise = {
  exerciseId: string;
  name: string;
  sessions: number;
  durationSec: number;
  distanceKm: number | null;
  /** Day of its latest session. */
  lastDay: Date;
};

export type CardioTotals = { sessions: number; sets: number; durationSec: number; distanceKm: number | null };

const addDistance = (a: number | null, b: number | null) => (b == null ? a : (a ?? 0) + b);

function groupBy<T>(rows: readonly T[], key: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const list = groups.get(k);
    if (list) list.push(row);
    else groups.set(k, [row]);
  }
  return groups;
}

/** Sessions of the rows (one exercise's, typically), oldest first. */
export function cardioSessions(rows: readonly CardioRow[]): CardioSession[] {
  return Array.from(groupBy(rows, (r) => r.workoutId).values(), (list) => ({
    workoutId: list[0].workoutId,
    name: list[0].workoutName,
    day: list[0].day,
    sets: new Set(list.map((r) => `${r.workoutExerciseId}:${r.setNumber}`)).size,
    durationSec: list.reduce((sum, r) => sum + r.durationSec, 0),
    distanceKm: list.reduce<number | null>((sum, r) => addDistance(sum, r.distanceKm), null),
  })).sort((a, b) => a.day.getTime() - b.day.getTime());
}

/** Time, distance and session count over the rows. */
export function cardioTotals(rows: readonly CardioRow[]): CardioTotals {
  return {
    sessions: new Set(rows.map((r) => r.workoutId)).size,
    sets: new Set(rows.map((r) => `${r.workoutExerciseId}:${r.setNumber}`)).size,
    durationSec: rows.reduce((sum, r) => sum + r.durationSec, 0),
    distanceKm: rows.reduce<number | null>((sum, r) => addDistance(sum, r.distanceKm), null),
  };
}

/** Each duration exercise of the rows, most time first. */
export function cardioExercises(rows: readonly CardioRow[]): CardioExercise[] {
  return Array.from(groupBy(rows, (r) => r.exerciseId).values(), (list) => ({
    exerciseId: list[0].exerciseId,
    name: list[0].exerciseName,
    sessions: new Set(list.map((r) => r.workoutId)).size,
    durationSec: list.reduce((sum, r) => sum + r.durationSec, 0),
    distanceKm: list.reduce<number | null>((sum, r) => addDistance(sum, r.distanceKm), null),
    lastDay: list.reduce((max, r) => (r.day > max ? r.day : max), list[0].day),
  })).sort((a, b) => b.durationSec - a.durationSec);
}

/** A session in the history, with the cardio time and distance it holds. */
export type SessionWithCardio = SessionSummary & { cardioSec: number; cardioKm: number | null };

/**
 * The lift sessions plus the sessions made of duration sets only, newest
 * first: a cardio session counts toward the goal and shows in the history.
 * A session's sets add its duration sets; volume and muscles stay lifts only.
 */
export function withCardioSessions(sessions: readonly SessionSummary[], cardio: readonly CardioRow[]): SessionWithCardio[] {
  const byWorkout = new Map(cardioSessions(cardio).map((s) => [s.workoutId, s]));
  const merged: SessionWithCardio[] = sessions.map((s) => {
    const c = byWorkout.get(s.workoutId);
    byWorkout.delete(s.workoutId);
    return c
      ? { ...s, sets: s.sets + c.sets, cardioSec: c.durationSec, cardioKm: c.distanceKm }
      : { ...s, cardioSec: 0, cardioKm: null };
  });
  for (const c of byWorkout.values()) {
    merged.push({
      workoutId: c.workoutId,
      name: c.name,
      day: c.day,
      volume: 0,
      sets: c.sets,
      muscles: [],
      cardioSec: c.durationSec,
      cardioKm: c.distanceKm,
    });
  }
  // Stable: lift sessions keep their same-day order, a cardio-only one goes after them.
  return merged.sort((a, b) => b.day.getTime() - a.day.getTime());
}
