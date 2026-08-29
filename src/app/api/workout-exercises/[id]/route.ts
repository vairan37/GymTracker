import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

const patchSchema = z.object({
  order: z.number().int().min(0).optional(),
  plannedSets: z.number().int().min(1).max(20).optional(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const workoutExercise = await prisma.workoutExercise.update({
    where: { id },
    data: parsed.data,
  });

  return NextResponse.json({ workoutExercise });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  await prisma.workoutExercise.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
