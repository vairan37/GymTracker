// Helpers for the template ("séance type") tiles.

import { muscleGroupOf, muscleLabel, type SimTemplate } from "@/lib/stats";

/** The latest session day (date, else creation) of each template, from the sessions duplicated from it. */
export function lastDoneByTemplate(
  sessions: readonly { sourceId: string | null; date: Date | null; createdAt: Date }[]
): Map<string, Date> {
  const latest = new Map<string, Date>();
  for (const s of sessions) {
    if (!s.sourceId) continue;
    const day = s.date ?? s.createdAt;
    const known = latest.get(s.sourceId);
    if (!known || day > known) latest.set(s.sourceId, day);
  }
  return latest;
}

/** The muscle groups a template works, most exercises first (ties: first seen), at most `max`. */
export function templateMuscles(exercises: readonly { target: string; bodyPart: string }[], max = 3): string[] {
  const counts = new Map<string, number>();
  for (const e of exercises) {
    const label = muscleLabel(muscleGroupOf(e));
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  // Map keeps insertion order and sort is stable, so ties stay in order of appearance.
  return Array.from(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, max)
    .map(([label]) => label);
}

/** A JSON column holding a list of strings, as one (anything else dropped). */
export function stringListOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((m): m is string => typeof m === "string") : [];
}

/** A JSON `secondaryMuscles` column as a list of muscle names (anything else dropped). */
export function secondaryMusclesOf(value: unknown): string[] {
  return stringListOf(value);
}

type TemplateRow = {
  id: string;
  name: string;
  exercises: readonly {
    plannedSets: number;
    plannedSetType: string;
    dropSteps: number;
    dropScope: string;
    trackMode?: string;
    plannedDurationSec?: number | null;
    plannedDistanceKm?: number | null;
    exercise: { target: string; bodyPart: string; secondaryMuscles: unknown };
  }[];
};

/** A template as loaded by Prisma, in the shape the week simulation computes on. */
export function toSimTemplate(t: TemplateRow): SimTemplate {
  return {
    id: t.id,
    name: t.name,
    exercises: t.exercises.map((we) => ({
      target: we.exercise.target,
      bodyPart: we.exercise.bodyPart,
      secondaryMuscles: secondaryMusclesOf(we.exercise.secondaryMuscles),
      plannedSets: we.plannedSets,
      plannedSetType: we.plannedSetType,
      dropSteps: we.dropSteps,
      dropScope: we.dropScope,
      trackMode: we.trackMode,
      plannedDurationSec: we.plannedDurationSec,
      plannedDistanceKm: we.plannedDistanceKm,
    })),
  };
}
