import type { Prisma } from "@/generated/prisma";

/** What to select on an Exercise to know where it comes from. */
export const originSelect = {
  ownerId: true,
  custom: { select: { sourceId: true } },
} satisfies Prisma.ExerciseSelect;

/**
 * Catalogue, the user's own exercise (tag « Perso ») or one added from the
 * marketplace (tag « Market »). A copy whose original was deleted loses its
 * link (sourceId → null) and shows as Perso.
 */
export function originOf(e: { ownerId: string | null; custom: { sourceId: string | null } | null }): {
  isCustom: boolean;
  fromMarket: boolean;
} {
  return { isCustom: e.ownerId != null, fromMarket: e.custom?.sourceId != null };
}
