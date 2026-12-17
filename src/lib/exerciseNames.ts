/**
 * Name comparison for custom exercises: a new exercise is refused when its
 * name is too close to one the user can already see (catalogue + their own),
 * so the library doesn't fill up with "Pompes" / "pompe" / "POMPES".
 */

/** Lowercase, no accents, punctuation as spaces, single spaces. */
export function normalizeExerciseName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Same words in alphabetical order, so "bench press barbell" == "barbell bench press". */
function sortedWords(normalized: string): string {
  return normalized.split(" ").sort().join(" ");
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = curr;
  }
  return prev[b.length];
}

/**
 * Edits allowed before two names count as different: about one per eight
 * characters, at least one — enough for a typo or a plural, not for another
 * word ("dumbbell" vs "barbell").
 */
function tolerance(a: string, b: string): number {
  return Math.max(1, Math.floor(Math.max(a.length, b.length) / 8));
}

/**
 * The first existing name too close to `name`: same words once accents,
 * case and punctuation are dropped, in any order, give or take a typo.
 *
 * @param existing - Names already taken, as stored.
 * @returns The clashing name as it was stored (to show it to the user), or
 *   `null` when `name` is free.
 * @example
 * findSimilarName("Développé couché", ["developpe couche"]); // "developpe couche"
 * findSimilarName("Curl haltères", ["Curl barre"]); // null
 */
export function findSimilarName(name: string, existing: Iterable<string>): string | null {
  const target = normalizeExerciseName(name);
  const targetSorted = sortedWords(target);
  for (const candidate of existing) {
    const other = normalizeExerciseName(candidate);
    if (Math.abs(other.length - target.length) > tolerance(target, other)) continue;
    if (
      levenshtein(target, other) <= tolerance(target, other) ||
      levenshtein(targetSorted, sortedWords(other)) <= tolerance(target, other)
    ) {
      return candidate;
    }
  }
  return null;
}
