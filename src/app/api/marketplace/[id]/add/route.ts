import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { addFromMarketplace } from "@/lib/server/marketplace";
import { copyUploadedImage } from "@/lib/server/customExerciseForm";
import { secondaryMusclesOf } from "@/lib/templates";
import type { ExerciseSummary } from "@/lib/types";
import { assertNever } from "@/lib/assertNever";

const bodySchema = z.object({ name: z.string().max(200).optional() });

/** Copies a listed exercise into the user's library, optionally under another name. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Connecte-toi pour ajouter un exercice." }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });

  const res = await addFromMarketplace(prisma, userId, id, { name: parsed.data.name, copyImage: copyUploadedImage });
  if (res.ok) {
    // The new copy, ready for the exercise picker to put in a workout.
    const e = await prisma.exercise.findUniqueOrThrow({
      where: { id: res.exerciseId },
      select: { id: true, name: true, category: true, bodyPart: true, equipment: true, target: true, image: true, secondaryMuscles: true },
    });
    const exercise: ExerciseSummary = { ...e, isCustom: true, fromMarket: true, secondaryMuscles: secondaryMusclesOf(e.secondaryMuscles) };
    return NextResponse.json({ ok: true, exerciseId: res.exerciseId, exercise });
  }
  switch (res.reason) {
    case "not_found":
      return NextResponse.json({ error: "Exercice introuvable." }, { status: 404 });
    case "own":
      return NextResponse.json({ error: "C'est ton exercice.", reason: res.reason }, { status: 400 });
    case "already_added":
      return NextResponse.json({ error: "Déjà dans ta bibliothèque.", reason: res.reason }, { status: 409 });
    case "invalid_name":
      return NextResponse.json({ error: res.message, reason: res.reason }, { status: 400 });
    case "similar":
      return NextResponse.json(
        { error: `Tu as déjà « ${res.similarTo} ».`, reason: res.reason, similarTo: res.similarTo },
        { status: 409 }
      );
    default:
      return assertNever(res);
  }
}
