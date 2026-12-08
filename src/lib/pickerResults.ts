import type { MarketplaceCard } from "@/lib/server/marketplace";
import type { ExerciseSummary } from "@/lib/types";

/** One line of an exercise picker: from the user's library, or a marketplace exercise to add. */
export type PickerItem = { kind: "library"; exercise: ExerciseSummary } | { kind: "market"; card: MarketplaceCard };

/**
 * Library exercises fetched per picker search. High with a query, so the
 * merged list (sorted by name) rarely cuts a marketplace match; lower when
 * just browsing by filter.
 */
export function pickerLimit(q: string): number {
  return q.trim() ? 200 : 50;
}

const byName = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" });
const nameOf = (i: PickerItem) => (i.kind === "market" ? i.card.name : i.exercise.name);

/**
 * The picker's single list: library (catalogue and own) and marketplace
 * exercises together, sorted by name, case ignored. When the server cut the
 * library list (`libraryCut`), a marketplace name sorting after its last one
 * is left out: it shows up once the search is narrower, like the catalogue
 * names past the cut.
 */
export function mergePickerResults(library: ExerciseSummary[], market: MarketplaceCard[], libraryCut: boolean): PickerItem[] {
  const items: PickerItem[] = [
    ...library.map((exercise) => ({ kind: "library" as const, exercise })),
    ...market.map((card) => ({ kind: "market" as const, card })),
  ].sort((a, b) => byName(nameOf(a), nameOf(b)));
  if (!libraryCut || library.length === 0) return items;
  const last = library.map((e) => e.name).sort(byName).at(-1)!;
  return items.filter((i) => i.kind === "library" || byName(i.card.name, last) <= 0);
}
