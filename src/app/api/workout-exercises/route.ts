import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { visibleExercises } from "@/lib/server/customExercises";
import { defaultPlanFor } from "@/lib/trackMode";

const createSchema = z.object({
  workoutId: z.string().min(1),
  exerciseId: z.string().min(1),
  plannedSets: z.number().int().min(1).max(20).default(3),
});

export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { workoutId, exerciseId, plannedSets } = parsed.data;

  const [workout, exercise] = await Promise.all([
    prisma.workout.findFirst({ where: { id: workoutId, userId } }),
    // Another user's custom exercise is as good as missing.
    prisma.exercise.findFirst({
      where: { id: exerciseId, ...visibleExercises(userId) },
      select: { id: true, category: true, bodyPart: true },
    }),
  ]);
  if (!workout || !exercise) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const last = await prisma.workoutExercise.findFirst({
    where: { workoutId },
    orderBy: { order: "desc" },
  });

  const workoutExercise = await prisma.workoutExercise.create({
    data: {
      workoutId,
      userId,
      exerciseId,
      plannedSets,
      // A cardio exercise starts as 1 × 20 min (see defaultPlanFor).
      ...defaultPlanFor(exercise),
      order: (last?.order ?? -1) + 1,
    },
    include: { exercise: true },
  });

  return NextResponse.json({ workoutExercise }, { status: 201 });
}
