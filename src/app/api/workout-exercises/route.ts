import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

const createSchema = z.object({
  workoutId: z.string().min(1),
  exerciseId: z.string().min(1),
  plannedSets: z.number().int().min(1).max(20).default(3),
});

export async function POST(request: NextRequest) {
  const body = await request.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { workoutId, exerciseId, plannedSets } = parsed.data;

  const last = await prisma.workoutExercise.findFirst({
    where: { workoutId },
    orderBy: { order: "desc" },
  });

  const workoutExercise = await prisma.workoutExercise.create({
    data: {
      workoutId,
      exerciseId,
      plannedSets,
      order: (last?.order ?? -1) + 1,
    },
    include: { exercise: true },
  });

  return NextResponse.json({ workoutExercise }, { status: 201 });
}
