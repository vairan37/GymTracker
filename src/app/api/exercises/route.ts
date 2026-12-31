import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { deleteUpload, parseCustomExerciseForm, resolveImage, similarError } from "@/lib/server/customExerciseForm";
import { createCustomExercise, findSimilarExercise, visibleExercises } from "@/lib/server/customExercises";
import type { Prisma } from "@/generated/prisma";
import { secondaryMusclesOf } from "@/lib/templates";
import { originOf, originSelect } from "@/lib/exerciseOrigin";
import { parsePickerFilters } from "@/lib/pickerFilters";
import { exerciseFilterWhere } from "@/lib/server/pickerFilters";

export async function GET(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const params = request.nextUrl.searchParams;
  const q = params.get("q")?.trim();
  const category = params.get("category");
  const equipment = params.get("equipment");
  const target = params.get("target");
  const bodyPart = params.get("bodyPart");
  const bodyParts = bodyPart ? bodyPart.split(",").filter(Boolean) : null;
  const limit = Math.min(Number(params.get("limit")) || 50, 500);

  const where: Prisma.ExerciseWhereInput = {
    // `zone` / `equip`: the exercise picker's filters.
    AND: [visibleExercises(userId), ...exerciseFilterWhere(parsePickerFilters(params))],
    ...(q ? { name: { contains: q } } : {}),
    ...(category ? { category } : {}),
    ...(equipment ? { equipment } : {}),
    ...(target ? { target } : {}),
    ...(bodyParts ? { bodyPart: { in: bodyParts } } : {}),
  };

  const exercises = await prisma.exercise.findMany({
    where,
    orderBy: { name: "asc" },
    take: limit,
    select: {
      id: true,
      name: true,
      category: true,
      bodyPart: true,
      equipment: true,
      target: true,
      image: true,
      secondaryMuscles: true,
      ...originSelect,
    },
  });

  return NextResponse.json({
    exercises: exercises.map(({ ownerId, custom, secondaryMuscles, ...e }) => ({
      ...e,
      ...originOf({ ownerId, custom }),
      secondaryMuscles: secondaryMusclesOf(secondaryMuscles),
    })),
  });
}

/** Creates a custom exercise from the form (multipart: fields + optional `image` file). */
export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Connecte-toi pour créer un exercice." }, { status: 401 });

  const form = await parseCustomExerciseForm(request);
  if (!form.ok) return form.response;

  // Checked before the upload so a refused name never leaves an orphan file.
  const similarTo = await findSimilarExercise(prisma, userId, form.input.name);
  if (similarTo) return similarError(similarTo);

  const resolved = await resolveImage(userId, form);
  if (!resolved.ok) return resolved.response;
  const image = resolved.image ?? null;

  const res = await createCustomExercise(prisma, userId, form.input, image);
  if (!res.ok) {
    if (image?.kind === "upload") await deleteUpload(image.url);
    return similarError(res.similarTo);
  }
  return NextResponse.json({ exerciseId: res.exerciseId }, { status: 201 });
}
