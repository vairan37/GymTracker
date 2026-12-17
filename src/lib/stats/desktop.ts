// Figures of the desktop stats pages, computed on the device from the synced data.

import { exerciseSessions, filterRows, setsByMuscle, type ExerciseSummary } from "./aggregate";
import type { StatRow } from "./dataset";
import { lastWeeks } from "./home";
import { muscleLabel, type MuscleSlug } from "./muscles";
import { assertNever } from "../assertNever";

export type MuscleWeeks = {
  weeks: { key: string; start: Date }[];
  muscles: { slug: MuscleSlug; label: string; sets: number[] }[];
};

/**
 * Main-muscle sets per muscle group for each of the last `weeks` Paris weeks,
 * oldest first. Cardio is left out, and forearms too unless worked at all.
 */
export function weeklySetsByMuscle(allRows: readonly StatRow[], today: Date, weeks = 12): MuscleWeeks {
  const spans = lastWeeks(today, weeks);
  const perWeek = spans.map((w) => setsByMuscle(filterRows(allRows, w.range)));
  const muscles = perWeek[0]
    .map((m) => ({ slug: m.slug, label: m.label, sets: perWeek.map((week) => week.find((x) => x.slug === m.slug)!.sets) }))
    .filter((m) => m.slug !== "cardio" && (m.slug !== "avant-bras" || m.sets.some((n) => n > 0)));
  return { weeks: spans.map(({ key, start }) => ({ key, start })), muscles };
}

function byKey<T>(rows: readonly T[], key: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const list = groups.get(k);
    if (list) list.push(row);
    else groups.set(k, [row]);
  }
  return groups;
}

/** PRs beaten per session (workoutId → count, only sessions with one), as `latestPrInRange` judges them. */
export function prsBySession(allRows: readonly StatRow[], bodyWeightKg: number | null): Map<string, number> {
  const counts = new Map<string, number>();
  for (const exRows of byKey(allRows, (r) => r.exerciseId).values()) {
    for (const s of exerciseSessions(exRows, bodyWeightKg)) {
      if (s.isPr && s.load != null) counts.set(s.workoutId, (counts.get(s.workoutId) ?? 0) + 1);
    }
  }
  return counts;
}

/** Distinct exercises per session (workoutId → count). */
export function exercisesBySession(rows: readonly StatRow[]): Map<string, number> {
  const ids = new Map<string, Set<string>>();
  for (const r of rows) {
    const set = ids.get(r.workoutId) ?? new Set<string>();
    set.add(r.exerciseId);
    ids.set(r.workoutId, set);
  }
  return new Map(Array.from(ids, ([workoutId, s]) => [workoutId, s.size]));
}

export type ExerciseTableSort = { key: "name" | "muscle" | "sessions" | "load" | "progression"; desc: boolean };

export const DEFAULT_EXERCISE_TABLE_SORT: ExerciseTableSort = { key: "load", desc: true };

/** The desktop exercise table's order: missing loads/progressions last either way, ties most recent first. */
export function sortExerciseTable(list: readonly ExerciseSummary[], sort: ExerciseTableSort): ExerciseSummary[] {
  const value = (e: ExerciseSummary): string | number | null => {
    switch (sort.key) {
      case "name":
        return e.name;
      case "muscle":
        return muscleLabel(e.muscle);
      case "sessions":
        return e.sessions;
      case "load":
        return e.lastLoad;
      case "progression":
        return e.progression;
      default:
        return assertNever(sort.key);
    }
  };
  return [...list].sort((a, b) => {
    const va = value(a);
    const vb = value(b);
    if (va == null || vb == null) {
      if (va != null) return -1;
      if (vb != null) return 1;
    } else {
      const c =
        typeof va === "string" && typeof vb === "string"
          ? va.localeCompare(vb, "fr")
          : typeof va === "number" && typeof vb === "number"
            ? va - vb
            : 0;
      if (c !== 0) return sort.desc ? -c : c;
    }
    return b.lastDay.getTime() - a.lastDay.getTime();
  });
}

/**
 * A filter's options, plus the selected value when the period no longer
 * offers it: otherwise the select shows its placeholder while the filter
 * still applies, and picking the placeholder fires no change to clear it.
 */
export function keepSelectedOption(
  options: readonly { value: string; label: string }[],
  selected: string,
  labelOf: (value: string) => string
): { value: string; label: string }[] {
  if (!selected || options.some((o) => o.value === selected)) return [...options];
  return [...options, { value: selected, label: labelOf(selected) }];
}
