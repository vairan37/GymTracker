/**
 * The marketplace: users publish their custom exercises, others copy them
 * into their own library. A copy is an ordinary custom exercise of its new
 * owner (sourceId points back), so nothing the author does later — edit,
 * unpublish, delete, close their account — touches it.
 */
import type { Prisma, PrismaClient } from "@/generated/prisma";
import { customFilterWhere } from "./pickerFilters";
import { hasFilters, NO_FILTERS, type PickerFilters } from "@/lib/pickerFilters";
import { findSimilarName } from "@/lib/exerciseNames";
import type { MuscleSlug } from "@/lib/stats/muscles";
import type { EquipmentGroupKey } from "@/lib/stats/equipment";
import { customExerciseSchema, isEquipmentKey, isMuscleSlug, type CustomExerciseInput } from "@/lib/customExercises";
import { createCustomExercise, findOwnCustomExercise, findSimilarExercise } from "./customExercises";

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
 *
 * @param opts.force - Publish despite a similar name (the user confirmed).
 * @returns `ok: true` when listed (or already listed); otherwise the reason
 *   it can't be, for the UI to explain: a copy, a URL image, no display name,
 *   the publication limit, or a similar name to confirm with `force`.
 * @throws If `userId` has no user row (Prisma `findUniqueOrThrow`).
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

  // Conditional write: an edit to a pasted url racing this call can't slip through.
  const { count } = await prisma.customExercise.updateMany({
    where: { id: current.id, publishedAt: null, OR: [{ imageUrl: null }, { imageKind: "upload" }] },
    data: { publishedAt: new Date() },
  });
  if (count === 0) {
    const now = await prisma.customExercise.findUnique({ where: { id: current.id }, select: { publishedAt: true } });
    return now?.publishedAt ? { ok: true } : { ok: false, reason: "url_image" };
  }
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

export interface MarketplaceCard {
  exerciseId: string;
  name: string;
  image: string | null;
  muscleGroup: MuscleSlug;
  equipment: EquipmentGroupKey;
  /** The author's display name — never their email or id. */
  author: string;
  /** Copies still in someone's library. */
  adds: number;
  mine: boolean;
  /** The user already has a (not deleted) copy. */
  added: boolean;
}

export interface MarketplaceDetail extends MarketplaceCard {
  instructions: string;
  publishedAt: Date;
  /** Hidden by reports: only its author still sees it. */
  hidden: boolean;
}

export interface MarketplaceFilters {
  q?: string;
  muscleGroup?: MuscleSlug;
  equipment?: EquipmentGroupKey;
  sort: "popular" | "recent";
}


/** The filters from the page's search params; unknown values are dropped. */
export function parseMarketplaceFilters(sp: Record<string, string | string[] | undefined>): MarketplaceFilters {
  const one = (k: string) => {
    const v = sp[k];
    return typeof v === "string" ? v.trim() : "";
  };
  const f: MarketplaceFilters = { sort: one("sort") === "recent" ? "recent" : "popular" };
  if (one("q")) f.q = one("q").slice(0, 100);
  const muscleGroup = one("muscleGroup");
  if (isMuscleSlug(muscleGroup)) f.muscleGroup = muscleGroup;
  const equipment = one("equipment");
  if (isEquipmentKey(equipment)) f.equipment = equipment;
  return f;
}

export const MARKETPLACE_PAGE = 100;

/** Only these columns ever leave the database for the marketplace. */
const cardSelect = {
  id: true,
  exerciseId: true,
  ownerId: true,
  name: true,
  imageUrl: true,
  imageKind: true,
  muscleGroup: true,
  equipment: true,
  instructions: true,
  publishedAt: true,
  hiddenAt: true,
  owner: { select: { displayName: true } },
} satisfies Prisma.CustomExerciseSelect;
type CardRow = Prisma.CustomExerciseGetPayload<{ select: typeof cardSelect }>;

/** Live copies per source, and the sources the user already copied. */
async function addStats(prisma: PrismaClient, userId: string, sourceIds: string[]) {
  const copies = await prisma.customExercise.findMany({
    where: { sourceId: { in: sourceIds }, exercise: { deletedAt: null } },
    select: { sourceId: true, ownerId: true },
  });
  const adds = new Map<string, number>();
  const added = new Set<string>();
  for (const c of copies) {
    adds.set(c.sourceId!, (adds.get(c.sourceId!) ?? 0) + 1);
    if (c.ownerId === userId) added.add(c.sourceId!);
  }
  return { adds, added };
}

/** Only our own uploads reach other users' browsers, whatever got stored. */
function publicImage(row: { imageUrl: string | null; imageKind: string | null }): string | null {
  return row.imageKind === "upload" ? row.imageUrl : null;
}

function toCard(row: CardRow, userId: string, stats: Awaited<ReturnType<typeof addStats>>): MarketplaceCard {
  return {
    exerciseId: row.exerciseId,
    name: row.name,
    image: publicImage(row),
    muscleGroup: row.muscleGroup as MuscleSlug,
    equipment: row.equipment as EquipmentGroupKey,
    author: row.owner.displayName ?? "",
    adds: stats.adds.get(row.id) ?? 0,
    mine: row.ownerId === userId,
    added: stats.added.has(row.id),
  };
}

/**
 * The listed exercises matching the filters, most added (or most recent)
 * first. Sorting by adds needs every match's count, so the cut to
 * MARKETPLACE_PAGE happens after it.
 */
export async function listMarketplace(prisma: PrismaClient, userId: string, f: MarketplaceFilters): Promise<MarketplaceCard[]> {
  const rows = await prisma.customExercise.findMany({
    where: {
      ...listedWhere(),
      ...(f.q ? { name: { contains: f.q } } : {}),
      ...(f.muscleGroup ? { muscleGroup: f.muscleGroup } : {}),
      ...(f.equipment ? { equipment: f.equipment } : {}),
    },
    orderBy: { publishedAt: "desc" },
    select: cardSelect,
  });
  const stats = await addStats(prisma, userId, rows.map((r) => r.id));
  const cards = rows.map((r) => toCard(r, userId, stats));
  if (f.sort === "popular") cards.sort((a, b) => b.adds - a.adds); // stable: ties stay newest first
  return cards.slice(0, MARKETPLACE_PAGE);
}

/** At most this many marketplace results in the exercise picker. */
export const PICKER_RESULTS = 10;

/**
 * Listed exercises matching `q` and the picker's filters that the user could
 * add: not their own, not already in their library. Most added first.
 * Nothing when there is neither a query nor a filter.
 */
export async function searchMarketplace(
  prisma: PrismaClient,
  userId: string,
  q: string,
  filters: PickerFilters = NO_FILTERS,
  limit = PICKER_RESULTS
): Promise<MarketplaceCard[]> {
  const query = q.trim();
  // Nothing typed and no filter: the picker only shows the library.
  if (!query && !hasFilters(filters)) return [];
  const rows = await prisma.customExercise.findMany({
    where: {
      ...listedWhere(),
      ...customFilterWhere(filters),
      ...(query ? { name: { contains: query } } : {}),
      ownerId: { not: userId },
    },
    orderBy: { publishedAt: "desc" },
    select: cardSelect,
  });
  const stats = await addStats(prisma, userId, rows.map((r) => r.id));
  return rows
    .map((r) => toCard(r, userId, stats))
    .filter((c) => !c.added)
    .sort((a, b) => b.adds - a.adds)
    .slice(0, limit);
}

export interface MyPublication extends MarketplaceCard {
  hidden: boolean;
}

/** The user's own published exercises, hidden ones included, newest first. */
export async function listMyPublications(prisma: PrismaClient, userId: string): Promise<MyPublication[]> {
  const rows = await prisma.customExercise.findMany({
    where: { ownerId: userId, publishedAt: { not: null }, exercise: { deletedAt: null } },
    orderBy: { publishedAt: "desc" },
    select: cardSelect,
  });
  const stats = await addStats(prisma, userId, rows.map((r) => r.id));
  return rows.map((r) => ({ ...toCard(r, userId, stats), hidden: r.hiddenAt != null }));
}

/** A listed exercise (or the user's own published one, even hidden), or null. */
export async function getMarketplaceExercise(
  prisma: PrismaClient,
  userId: string,
  exerciseId: string
): Promise<MarketplaceDetail | null> {
  const row = await prisma.customExercise.findFirst({
    where: {
      exerciseId,
      OR: [listedWhere(), { ownerId: userId, publishedAt: { not: null }, exercise: { deletedAt: null } }],
    },
    select: cardSelect,
  });
  if (!row) return null;
  const stats = await addStats(prisma, userId, [row.id]);
  return {
    ...toCard(row, userId, stats),
    instructions: row.instructions,
    publishedAt: row.publishedAt!,
    hidden: row.hiddenAt != null,
  };
}

/**
 * Flags another user's listed exercise, once per user. The REPORTS_TO_HIDE-th
 * distinct report hides it until someone clears hiddenAt by hand.
 */
export async function reportExercise(
  prisma: PrismaClient,
  userId: string,
  exerciseId: string
): Promise<{ ok: true } | { ok: false; reason: "not_found" | "own" }> {
  const target = await prisma.customExercise.findFirst({
    where: { exerciseId, ...listedWhere() },
    select: { id: true, ownerId: true },
  });
  if (!target) return { ok: false, reason: "not_found" };
  if (target.ownerId === userId) return { ok: false, reason: "own" };

  await prisma.exerciseReport.upsert({
    where: { customExerciseId_reporterId: { customExerciseId: target.id, reporterId: userId } },
    create: { customExerciseId: target.id, reporterId: userId },
    update: {},
  });
  const reports = await prisma.exerciseReport.count({ where: { customExerciseId: target.id } });
  if (reports >= REPORTS_TO_HIDE) {
    await prisma.customExercise.update({ where: { id: target.id }, data: { hiddenAt: new Date() } });
  }
  return { ok: true };
}

/** Copies a published image into the user's own storage; null when it can't (the copy then has none). */
export type CopyImage = (sourceUrl: string, userId: string) => Promise<string | null>;

export type AddResult =
  | { ok: true; exerciseId: string }
  | { ok: false; reason: "not_found" | "own" | "already_added" }
  | { ok: false; reason: "invalid_name"; message: string }
  | { ok: false; reason: "similar"; similarTo: string };

/**
 * Copies a listed exercise into the user's library as their own custom
 * exercise (sourceId → the original), under `name` when given. A name close
 * to one the user already has asks for another, before any image is copied.
 *
 * @param opts.name - The name to save the copy under, when the user renamed
 *   it after a `similar` answer; the original name otherwise.
 * @param opts.copyImage - Duplicates an uploaded image so the copy survives
 *   the author deleting theirs (injected: tests don't touch Blob storage).
 * @returns The new exercise's id, or why nothing was added. `similar` comes
 *   with the clashing name, `invalid_name` with the validation message.
 */
export async function addFromMarketplace(
  prisma: PrismaClient,
  userId: string,
  exerciseId: string,
  opts: { name?: string; copyImage: CopyImage }
): Promise<AddResult> {
  const source = await prisma.customExercise.findFirst({ where: { exerciseId, ...listedWhere() } });
  if (!source) return { ok: false, reason: "not_found" };
  if (source.ownerId === userId) return { ok: false, reason: "own" };

  const existing = await prisma.customExercise.count({
    where: { ownerId: userId, sourceId: source.id, exercise: { deletedAt: null } },
  });
  if (existing > 0) return { ok: false, reason: "already_added" };

  const parsed = customExerciseSchema.shape.name.safeParse(opts.name ?? source.name);
  if (!parsed.success) return { ok: false, reason: "invalid_name", message: parsed.error.issues[0].message };
  const input: CustomExerciseInput = {
    name: parsed.data,
    muscleGroup: source.muscleGroup as MuscleSlug,
    equipment: source.equipment as EquipmentGroupKey,
    instructions: source.instructions,
    imageUrl: null,
  };

  const similarTo = await findSimilarExercise(prisma, userId, input.name);
  if (similarTo) return { ok: false, reason: "similar", similarTo };

  const sourceImage = publicImage(source);
  const imageUrl = sourceImage ? await opts.copyImage(sourceImage, userId) : null;
  const res = await createCustomExercise(prisma, userId, input, imageUrl ? { url: imageUrl, kind: "upload" } : null, {
    sourceId: source.id,
  });
  return res.ok ? res : { ok: false, reason: "similar", similarTo: res.similarTo };
}

export interface PublicationStatus {
  published: boolean;
  /** Hidden by reports (still published from the author's side). */
  hidden: boolean;
  /** Added from the marketplace: can't be published. */
  isCopy: boolean;
  adds: number;
  displayName: string | null;
}

/** What the publish toggle shows on the user's own custom exercise; null for any other exercise. */
export async function publicationStatus(
  prisma: PrismaClient,
  userId: string,
  exerciseId: string
): Promise<PublicationStatus | null> {
  const current = await findOwnCustomExercise(prisma, userId, exerciseId);
  if (!current) return null;
  const [stats, user] = await Promise.all([
    addStats(prisma, userId, [current.id]),
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { displayName: true } }),
  ]);
  return {
    published: current.publishedAt != null,
    hidden: current.hiddenAt != null,
    isCopy: current.sourceId != null,
    adds: stats.adds.get(current.id) ?? 0,
    displayName: user.displayName,
  };
}
