// Helpers for the template ("séance type") tiles.

import { muscleGroupOf, muscleLabel } from "@/lib/stats";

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
