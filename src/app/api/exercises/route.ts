import { NextRequest, NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { customExerciseSchema, IMAGE_TYPES, MAX_IMAGE_BYTES } from "@/lib/customExercises";
import { createCustomExercise, findSimilarExercise, visibleExercises } from "@/lib/server/customExercises";
import type { Prisma } from "@/generated/prisma";

export async function GET(request: NextRequest) {
  const userId = await requireUserId();
  const params = request.nextUrl.searchParams;
  const q = params.get("q")?.trim();
  const category = params.get("category");
  const equipment = params.get("equipment");
  const target = params.get("target");
  const bodyPart = params.get("bodyPart");
  const bodyParts = bodyPart ? bodyPart.split(",").filter(Boolean) : null;
  const limit = Math.min(Number(params.get("limit")) || 50, 500);

  const where: Prisma.ExerciseWhereInput = {
    AND: [visibleExercises(userId)],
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
      ownerId: true,
    },
  });

  return NextResponse.json({
    exercises: exercises.map(({ ownerId, ...e }) => ({ ...e, isCustom: ownerId != null })),
  });
}

/** Creates a custom exercise from the form (multipart: fields + optional `image` file). */
export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Connecte-toi pour créer un exercice." }, { status: 401 });

  const form = await request.formData();
  const field = (k: string) => (typeof form.get(k) === "string" ? (form.get(k) as string) : "");
  const parsed = customExerciseSchema.safeParse({
    name: field("name"),
    muscleGroup: field("muscleGroup"),
    equipment: field("equipment"),
    instructions: field("instructions"),
    imageUrl: field("imageUrl"),
  });
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0].message }, { status: 400 });
  }
  const input = parsed.data;

  const file = form.get("image");
  const upload = file instanceof File && file.size > 0 ? file : null;
  if (upload) {
    if (!(IMAGE_TYPES as readonly string[]).includes(upload.type)) {
      return NextResponse.json({ error: "Format d'image non pris en charge (GIF, PNG, JPEG ou WebP)." }, { status: 400 });
    }
    if (upload.size > MAX_IMAGE_BYTES) {
      return NextResponse.json({ error: "L'image dépasse 4 Mo." }, { status: 400 });
    }
  }

  // Checked before the upload so a refused name never leaves an orphan file.
  const similarTo = await findSimilarExercise(prisma, userId, input.name);
  if (similarTo) return similarError(similarTo);

  let image: { url: string; kind: "upload" | "url" } | null = input.imageUrl ? { url: input.imageUrl, kind: "url" } : null;
  if (upload) {
    try {
      const blob = await put(`exercises/${userId}/image.${upload.type.split("/")[1]}`, upload, {
        access: "public",
        addRandomSuffix: true,
        contentType: upload.type,
      });
      image = { url: blob.url, kind: "upload" };
    } catch (err) {
      console.error("custom exercise image upload failed", err);
      return NextResponse.json(
        { error: "L'envoi de l'image a échoué. Réessaie, ou colle plutôt une URL." },
        { status: 502 }
      );
    }
  }

  const res = await createCustomExercise(prisma, userId, input, image);
  if (!res.ok) return similarError(res.similarTo);
  return NextResponse.json({ exerciseId: res.exerciseId }, { status: 201 });
}

function similarError(similarTo: string) {
  return NextResponse.json(
    { error: `Un exercice au nom trop proche existe déjà : « ${similarTo} ». Choisis un autre nom ou utilise celui-ci.`, similarTo },
    { status: 409 }
  );
}
