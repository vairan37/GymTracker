import type { MarketplaceCard } from "@/lib/server/marketplace";
import type { ExerciseSummary } from "@/lib/types";

/** One line of an exercise picker: from the user's library, or a marketplace exercise to add. */
export type PickerItem = { kind: "library"; exercise: ExerciseSummary } | { kind: "market"; card: MarketplaceCard };

/**
 * The picker's single list: the user's own exercises, then marketplace ones,
 * then the catalogue, each in the order it came. The catalogue is cut by the
 * server, so sorting everything by name would push the rare ones out of sight.
 */
export function mergePickerResults(library: ExerciseSummary[], market: MarketplaceCard[]): PickerItem[] {
  const own = library.filter((e) => e.isCustom);
  const catalogue = library.filter((e) => !e.isCustom);
  return [
    ...own.map((exercise) => ({ kind: "library" as const, exercise })),
    ...market.map((card) => ({ kind: "market" as const, card })),
    ...catalogue.map((exercise) => ({ kind: "library" as const, exercise })),
  ];
}
