/**
 * The marketplace: users publish their custom exercises, others copy them
 * into their own library. A copy is an ordinary custom exercise of its new
 * owner (sourceId points back), so nothing the author does later — edit,
 * unpublish, delete, close their account — touches it.
 */
import type { Prisma, PrismaClient } from "@/generated/prisma";
import { findSimilarName } from "@/lib/exerciseNames";
import { findOwnCustomExercise } from "./customExercises";

export const MAX_PUBLISHED = 20;
/** Distinct reports that take an exercise off the marketplace (hiddenAt). */
export const REPORTS_TO_HIDE = 3;

/** Exercises anyone can browse and add: published, not hidden by reports, not deleted. */
export function listedWhere(): Prisma.CustomExerciseWhereInput {
  return { publishedAt: { not: null }, hiddenAt: null, exercise: { deletedAt: null } };
}

export type PublishResult =
  | { ok: true }
  | { ok: false; reason: "not_found" | "is_copy" | "url_image" | "no_display_name" | "limit" }
  | { ok: false; reason: "similar"; similarTo: string };

/**
 * Lists the user's own exercise on the marketplace. A name close to the
 * catalogue or to another user's listed exercise is only a warning: the
 * caller confirms with `force`.
 */
export async function publishExercise(
  prisma: PrismaClient,
  userId: string,
  exerciseId: string,
  opts: { force?: boolean }
): Promise<PublishResult> {
  const current = await findOwnCustomExercise(prisma, userId, exerciseId);
  if (!current) return { ok: false, reason: "not_found" };
  if (current.publishedAt) return { ok: true };
  if (current.sourceId) return { ok: false, reason: "is_copy" };
  if (current.imageUrl && current.imageKind !== "upload") return { ok: false, reason: "url_image" };

  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { displayName: true } });
  if (!user.displayName) return { ok: false, reason: "no_display_name" };

  const published = await prisma.customExercise.count({ where: { ownerId: userId, publishedAt: { not: null } } });
  if (published >= MAX_PUBLISHED) return { ok: false, reason: "limit" };

  if (!opts.force) {
    const [catalogue, listed] = await Promise.all([
      prisma.exercise.findMany({ where: { ownerId: null }, select: { name: true } }),
      prisma.customExercise.findMany({ where: { ...listedWhere(), ownerId: { not: userId } }, select: { name: true } }),
    ]);
    const similarTo = findSimilarName(current.name, [...catalogue, ...listed].map((r) => r.name));
    if (similarTo) return { ok: false, reason: "similar", similarTo };
  }

  await prisma.customExercise.update({ where: { id: current.id }, data: { publishedAt: new Date() } });
  return { ok: true };
}

/** Takes the user's own exercise off the marketplace; copies already made stay. */
export async function unpublishExercise(
  prisma: PrismaClient,
  userId: string,
  exerciseId: string
): Promise<{ ok: true } | { ok: false; reason: "not_found" }> {
  const current = await findOwnCustomExercise(prisma, userId, exerciseId);
  if (!current) return { ok: false, reason: "not_found" };
  await prisma.customExercise.update({ where: { id: current.id }, data: { publishedAt: null } });
  return { ok: true };
}
