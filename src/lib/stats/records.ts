import { exerciseSessions, type LiftPoint } from "./aggregate";
import type { UserSetLogRow } from "./core";

/**
 * The set of today's session that beat the exercise's load record (PR, the
 * heaviest load of the earlier sessions), or null. Only one per exercise: the
 * first set that reached today's heaviest load. No record on a first time
 * (nothing to beat). The load is the one of the PR shown in the session
 * (exerciseSessions: progression mode, bodyweight added).
 */
export function recordSetNumber(
  history: readonly LiftPoint[],
  todayRows: readonly UserSetLogRow[],
  bodyWeightKg: number | null
): number | null {
  const loads = history.flatMap((s) => (s.load == null ? [] : [s.load]));
  if (loads.length === 0) return null;
  const previousPr = Math.max(...loads);

  const loadUpTo = (setNumber: number) =>
    exerciseSessions(
      todayRows.filter((r) => r.setNumber <= setNumber),
      bodyWeightKg
    )[0]?.load ?? null;

  const setNumbers = [...new Set(todayRows.map((r) => r.setNumber))].sort((a, b) => a - b);
  if (setNumbers.length === 0) return null;
  const best = loadUpTo(setNumbers[setNumbers.length - 1]);
  if (best == null || best <= previousPr) return null;
  return setNumbers.find((n) => loadUpTo(n) === best) ?? null;
}
