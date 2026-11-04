import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { visibleExercises } from "@/lib/server/customExercises";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const userId = await requireUserId();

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
      ownerId: true,
    },
  });

  if (!exercise) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { ownerId, ...rest } = exercise;
  return NextResponse.json({ exercise: { ...rest, isCustom: ownerId != null } });
}
