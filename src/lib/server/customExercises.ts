import type { Prisma, PrismaClient } from "@/generated/prisma";
import { findSimilarName } from "@/lib/exerciseNames";
import { toExerciseColumns, type CustomExerciseInput } from "@/lib/customExercises";

/** The catalogue plus the user's own custom exercises — never another user's. */
export function visibleExercises(userId: string | null): Prisma.ExerciseWhereInput {
  return userId ? { OR: [{ ownerId: null }, { ownerId: userId }] } : { ownerId: null };
}

/** The name of a visible exercise too close to `name`, or null when it is free. */
export async function findSimilarExercise(prisma: PrismaClient, userId: string, name: string) {
  const rows = await prisma.exercise.findMany({ where: visibleExercises(userId), select: { name: true } });
  return findSimilarName(
    name,
    rows.map((r) => r.name)
  );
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
  image: { url: string; kind: "upload" | "url" } | null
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
          name: input.name,
          muscleGroup: input.muscleGroup,
          equipment: input.equipment,
          instructions: input.instructions,
          imageUrl: image?.url ?? null,
          imageKind: image?.kind ?? null,
        },
      },
    },
  });
  return { ok: true, exerciseId };
}
