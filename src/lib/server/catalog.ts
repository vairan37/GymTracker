import type { PrismaClient } from "@/generated/prisma";
import type { CatalogExercise } from "@/lib/sync/protocol";
import { secondaryMusclesOf } from "@/lib/templates";
import { visibleExercises } from "./customExercises";

/**
 * Every exercise the user can pick (the catalogue and their own), light
 * enough for the device to keep and search offline: no instructions.
 */
export async function catalogExercises(prisma: PrismaClient, userId: string): Promise<CatalogExercise[]> {
  const rows = await prisma.exercise.findMany({
    where: visibleExercises(userId),
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      category: true,
      bodyPart: true,
      equipment: true,
      target: true,
      secondaryMuscles: true,
      image: true,
      gifUrl: true,
      ownerId: true,
    },
  });
  return rows.map(({ ownerId, secondaryMuscles, ...e }) => ({
    ...e,
    secondaryMuscles: secondaryMusclesOf(secondaryMuscles),
    isCustom: ownerId != null,
  }));
}
