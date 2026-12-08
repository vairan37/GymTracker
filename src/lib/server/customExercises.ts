import type { Prisma, PrismaClient } from "@/generated/prisma";
import { findSimilarName } from "@/lib/exerciseNames";
import { toExerciseColumns, type CustomExerciseInput } from "@/lib/customExercises";

/**
 * The catalogue plus the user's own custom exercises — never another user's,
 * nor the ones they deleted (those only live on in past workouts).
 */
export function visibleExercises(userId: string | null): Prisma.ExerciseWhereInput {
  return userId
    ? { deletedAt: null, OR: [{ ownerId: null }, { ownerId: userId }] }
    : { ownerId: null };
}

/**
 * The name of a visible exercise too close to `name`, or null when it is free.
 * `exceptId` leaves out the exercise being renamed.
 */
export async function findSimilarExercise(prisma: PrismaClient, userId: string, name: string, exceptId?: string) {
  const rows = await prisma.exercise.findMany({
    where: { ...visibleExercises(userId), ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { name: true },
  });
  return findSimilarName(
    name,
    rows.map((r) => r.name)
  );
}

export type ExerciseImageRef = { url: string; kind: "upload" | "url" };

/** The user's own, not deleted, custom exercise — what edit and delete act on. */
export function findOwnCustomExercise(prisma: PrismaClient, userId: string, exerciseId: string) {
  return prisma.customExercise.findFirst({
    where: { exerciseId, ownerId: userId, exercise: { deletedAt: null } },
  });
}

export type CreateResult = { ok: true; exerciseId: string } | { ok: false; similarTo: string };

/**
 * Creates the custom exercise and the Exercise row mirroring it. Checks the
 * name again so a duplicate can't slip in between the form and the insert.
 */
export async function createCustomExercise(
  prisma: PrismaClient,
  userId: string,
  input: CustomExerciseInput,
  image: ExerciseImageRef | null,
  opts: { sourceId?: string } = {}
): Promise<CreateResult> {
  const similarTo = await findSimilarExercise(prisma, userId, input.name);
  if (similarTo) return { ok: false, similarTo };

  const exerciseId = `custom_${crypto.randomUUID()}`;
  await prisma.exercise.create({
    data: {
      id: exerciseId,
      ...toExerciseColumns(input, image?.url ?? null),
      ownerId: userId,
      custom: {
        create: {
          ownerId: userId,
          ...customColumns(input, image),
          sourceId: opts.sourceId,
        },
      },
    },
  });
  return { ok: true, exerciseId };
}

export type UpdateResult =
  | { ok: true; replacedUpload: string | null }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "published_url_image" }
  | { ok: false; reason: "similar"; similarTo: string };

/**
 * Rewrites the user's custom exercise and its Exercise row. `image`
 * undefined keeps the current picture; null removes it. `replacedUpload` is
 * the uploaded file no longer referenced, for the caller to delete.
 */
export async function updateCustomExercise(
  prisma: PrismaClient,
  userId: string,
  exerciseId: string,
  input: CustomExerciseInput,
  image: ExerciseImageRef | null | undefined
): Promise<UpdateResult> {
  const current = await findOwnCustomExercise(prisma, userId, exerciseId);
  if (!current) return { ok: false, reason: "not_found" };

  const similarTo = await findSimilarExercise(prisma, userId, input.name, exerciseId);
  if (similarTo) return { ok: false, reason: "similar", similarTo };

  const next: ExerciseImageRef | null =
    image === undefined
      ? current.imageUrl
        ? { url: current.imageUrl, kind: current.imageKind === "upload" ? "upload" : "url" }
        : null
      : image;
  // Other users' browsers load a published exercise's image: only our uploads.
  if (current.publishedAt && next?.kind === "url") return { ok: false, reason: "published_url_image" };

  await prisma.exercise.update({
    where: { id: exerciseId },
    data: {
      ...toExerciseColumns(input, next?.url ?? null),
      custom: { update: customColumns(input, next) },
    },
  });

  const replacedUpload =
    current.imageKind === "upload" && current.imageUrl && current.imageUrl !== next?.url ? current.imageUrl : null;
  return { ok: true, replacedUpload };
}

export type DeleteResult =
  | { ok: true; mode: "deleted"; removedUpload: string | null }
  | { ok: true; mode: "hidden" }
  | { ok: false; reason: "not_found" };

/**
 * Deletes the user's custom exercise. One already used in a workout is only
 * hidden (and unpublished), so past sessions, history and stats keep it; an
 * unused one is removed for good (its CustomExercise row goes with it, and its
 * marketplace copies lose their sourceId but stay).
 */
export async function deleteCustomExercise(
  prisma: PrismaClient,
  userId: string,
  exerciseId: string
): Promise<DeleteResult> {
  const current = await findOwnCustomExercise(prisma, userId, exerciseId);
  if (!current) return { ok: false, reason: "not_found" };

  const used = await prisma.workoutExercise.count({ where: { exerciseId } });
  if (used > 0) {
    // Hidden from everyone, so off the marketplace too.
    await prisma.exercise.update({
      where: { id: exerciseId },
      data: { deletedAt: new Date(), custom: { update: { publishedAt: null } } },
    });
    return { ok: true, mode: "hidden" };
  }

  await prisma.exercise.delete({ where: { id: exerciseId } });
  return {
    ok: true,
    mode: "deleted",
    removedUpload: current.imageKind === "upload" ? current.imageUrl : null,
  };
}

function customColumns(input: CustomExerciseInput, image: ExerciseImageRef | null) {
  return {
    name: input.name,
    muscleGroup: input.muscleGroup,
    equipment: input.equipment,
    instructions: input.instructions,
    imageUrl: image?.url ?? null,
    imageKind: image?.kind ?? null,
  };
}
