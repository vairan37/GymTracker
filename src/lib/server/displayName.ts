import { z } from "zod";
import { Prisma, type PrismaClient } from "@/generated/prisma";

/** The public name on the marketplace: 3 to 24 letters, digits, `_`, `.` or `-`. */
export const displayNameSchema = z
  .string()
  .trim()
  .min(3, "Le pseudo doit faire au moins 3 caractères.")
  .max(24, "Le pseudo doit faire 24 caractères au plus.")
  .regex(/^[\p{L}\p{N}_.-]+$/u, "Lettres, chiffres, « _ », « . » ou « - » seulement.");

export type SetDisplayNameResult =
  | { ok: true; displayName: string | null }
  | { ok: false; reason: "invalid"; message: string }
  | { ok: false; reason: "taken" }
  | { ok: false; reason: "required_while_published" };

/**
 * Sets (or clears, with null or blank) the user's display name. Unique
 * regardless of case; kept as long as one of their exercises is published, so
 * a listed exercise always has an author to show.
 */
export async function setDisplayName(
  prisma: PrismaClient,
  userId: string,
  raw: string | null
): Promise<SetDisplayNameResult> {
  if (raw === null || raw.trim() === "") {
    const published = await prisma.customExercise.count({ where: { ownerId: userId, publishedAt: { not: null } } });
    if (published > 0) return { ok: false, reason: "required_while_published" };
    await prisma.user.update({ where: { id: userId }, data: { displayName: null } });
    return { ok: true, displayName: null };
  }

  const parsed = displayNameSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: "invalid", message: parsed.error.issues[0].message };
  const displayName = parsed.data;

  // SQLite's lower() folds ASCII only, which covers the usual collisions.
  const clash = await prisma.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "User" WHERE lower("displayName") = lower(${displayName}) AND "id" <> ${userId} LIMIT 1`;
  if (clash.length > 0) return { ok: false, reason: "taken" };

  try {
    await prisma.user.update({ where: { id: userId }, data: { displayName } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { ok: false, reason: "taken" };
    throw err;
  }
  return { ok: true, displayName };
}
