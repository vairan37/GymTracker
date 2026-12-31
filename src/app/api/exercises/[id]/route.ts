import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import {
  deleteCustomExercise,
  findOwnCustomExercise,
  findSimilarExercise,
  updateCustomExercise,
  visibleExercises,
} from "@/lib/server/customExercises";
import { deleteUpload, parseCustomExerciseForm, resolveImage, similarError } from "@/lib/server/customExerciseForm";
import { originOf, originSelect } from "@/lib/exerciseOrigin";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const exercise = await prisma.exercise.findFirst({
    where: { id, ...visibleExercises(userId) },
    select: {
      id: true,
      name: true,
      category: true,
      bodyPart: true,
      equipment: true,
      target: true,
      muscleGroup: true,
      secondaryMuscles: true,
      instructionsFr: true,
      instructionStepsFr: true,
      image: true,
      gifUrl: true,
      attribution: true,
      ...originSelect,
    },
  });

  if (!exercise) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { ownerId, custom, ...rest } = exercise;
  return NextResponse.json({ exercise: { ...rest, ...originOf({ ownerId, custom }) } });
}

/** Edits the user's custom exercise (same multipart form as creation, plus imageAction "keep"). */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Connecte-toi pour modifier un exercice." }, { status: 401 });

  if (!(await findOwnCustomExercise(prisma, userId, id))) {
    return NextResponse.json({ error: "Exercice introuvable." }, { status: 404 });
  }
  const form = await parseCustomExerciseForm(request);
  if (!form.ok) return form.response;

  // Checked before the upload so a refused name never leaves an orphan file.
  const similarTo = await findSimilarExercise(prisma, userId, form.input.name, id);
  if (similarTo) return similarError(similarTo);

  const resolved = await resolveImage(userId, form);
  if (!resolved.ok) return resolved.response;
  const image = resolved.image;

  const res = await updateCustomExercise(prisma, userId, id, form.input, image);
  if (!res.ok) {
    if (image?.kind === "upload") await deleteUpload(image.url);
    if (res.reason === "similar") return similarError(res.similarTo);
    if (res.reason === "published_url_image") {
      return NextResponse.json(
        { error: "Un exercice publié n'accepte que des images envoyées en fichier. Envoie un fichier ou dépublie-le." },
        { status: 400 }
      );
    }
    return NextResponse.json({ error: "Exercice introuvable." }, { status: 404 });
  }
  await deleteUpload(res.replacedUpload);
  return NextResponse.json({ exerciseId: id });
}

/** Deletes the user's custom exercise, or hides it when a workout still uses it. */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Connecte-toi pour supprimer un exercice." }, { status: 401 });

  const res = await deleteCustomExercise(prisma, userId, id);
  if (!res.ok) return NextResponse.json({ error: "Exercice introuvable." }, { status: 404 });
  if (res.mode === "deleted") await deleteUpload(res.removedUpload);
  return NextResponse.json({ mode: res.mode });
}
