// The desktop exercise library: what the user already did with each exercise,
// muscle zones for the filters, and links that keep the filters.

import {
  MUSCLE_ZONES,
  exerciseSessions,
  muscleGroup,
  muscleGroupOf,
  type MuscleZone,
  type UserSetLogRow,
} from "@/lib/stats";

export type Practice = {
  /** Heaviest load of any session; null when no session had a load (bodyweight only). */
  record: number | null;
  sessions: number;
  lastDay: Date;
};

export function practiceByExercise(rows: readonly UserSetLogRow[], bodyWeightKg: number | null): Map<string, Practice> {
  const byExercise = new Map<string, UserSetLogRow[]>();
  for (const r of rows) {
    const list = byExercise.get(r.exerciseId);
    if (list) list.push(r);
    else byExercise.set(r.exerciseId, [r]);
  }
  const out = new Map<string, Practice>();
  for (const [id, exRows] of byExercise) {
    const sessions = exerciseSessions(exRows, bodyWeightKg);
    if (sessions.length === 0) continue;
    const loads = sessions.flatMap((s) => (s.load == null ? [] : [s.load]));
    out.set(id, {
      record: loads.length ? Math.max(...loads) : null,
      sessions: sessions.length,
      lastDay: sessions[sessions.length - 1].day,
    });
  }
  return out;
}

export function zoneOfExercise(e: { target: string; bodyPart: string }): MuscleZone {
  return muscleGroup(muscleGroupOf(e)).zone;
}

export function zoneCounts(
  list: readonly { target: string; bodyPart: string }[]
): { key: MuscleZone; label: string; count: number }[] {
  const counts = new Map<MuscleZone, number>();
  for (const e of list) {
    const z = zoneOfExercise(e);
    counts.set(z, (counts.get(z) ?? 0) + 1);
  }
  return MUSCLE_ZONES.map((z) => ({ key: z.key, label: z.label, count: counts.get(z.key) ?? 0 }));
}

export function splitPractised<T extends { id: string }>(
  list: readonly T[],
  practice: ReadonlyMap<string, Practice>
): { practised: T[]; others: T[] } {
  const practised: T[] = [];
  const others: T[] = [];
  for (const e of list) (practice.has(e.id) ? practised : others).push(e);
  practised.sort((a, b) => practice.get(b.id)!.lastDay.getTime() - practice.get(a.id)!.lastDay.getTime());
  return { practised, others };
}

export const LIBRARY_PARAMS = ["q", "zone", "equipment", "source", "category", "target"] as const;

/** The library, or an exercise in it, keeping only the library's own filters. */
export function libraryHref(id: string | null, params: Record<string, string | string[] | undefined>): string {
  const kept = new URLSearchParams();
  for (const key of LIBRARY_PARAMS) {
    const v = params[key];
    if (typeof v === "string" && v) kept.set(key, v);
  }
  const path = id ? `/exercises/${id}` : "/exercises";
  const qs = kept.toString();
  return qs ? `${path}?${qs}` : path;
}
