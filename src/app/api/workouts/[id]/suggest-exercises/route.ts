import { NextRequest, NextResponse } from "next/server";
import { defaultPlanFor } from "@/lib/trackMode";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { visibleExercises } from "@/lib/server/customExercises";

const addSchema = z.object({
  exerciseIds: z.array(z.string().min(1)).min(1).max(50),
  plannedSets: z.number().int().min(1).max(20).default(3),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id: workoutId } = await params;
  const body = await request.json();
  const parsed = addSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { exerciseIds, plannedSets } = parsed.data;

  const workout = await prisma.workout.findFirst({ where: { id: workoutId, userId } });
  if (!workout) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const existingIds = new Set(
    (
      await prisma.workoutExercise.findMany({
        where: { workoutId },
        select: { exerciseId: true },
      })
    ).map((we) => we.exerciseId)
  );

  const last = await prisma.workoutExercise.findFirst({
    where: { workoutId },
    orderBy: { order: "desc" },
  });
  let nextOrder = (last?.order ?? -1) + 1;

  // Another user's custom exercise is skipped like an unknown id.
  const visible = new Map(
    (
      await prisma.exercise.findMany({
        where: { id: { in: exerciseIds }, ...visibleExercises(userId) },
        select: { id: true, category: true, bodyPart: true },
      })
    ).map((e) => [e.id, e] as const)
  );

  const created = [];
  for (const exerciseId of exerciseIds) {
    if (existingIds.has(exerciseId) || !visible.has(exerciseId)) continue;
    const we = await prisma.workoutExercise.create({
      data: { workoutId, userId, exerciseId, plannedSets, ...defaultPlanFor(visible.get(exerciseId)!), order: nextOrder },
      include: { exercise: true },
    });
    nextOrder++;
    existingIds.add(exerciseId);
    created.push(we);
  }

  return NextResponse.json({ workoutExercises: created }, { status: 201 });
}
