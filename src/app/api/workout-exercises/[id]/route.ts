import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { recordTombstones } from "@/lib/server/tombstones";
import { requireUserId } from "@/lib/session";
import { setPlanSchema } from "@/lib/sets";

const patchSchema = setPlanSchema.partial().extend({
  order: z.number().int().min(0).optional(),
  plannedSets: z.number().int().min(1).max(20).optional(),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const owned = await prisma.workoutExercise.findFirst({ where: { id, workout: { userId } } });
  if (!owned) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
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
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const owned = await prisma.workoutExercise.findFirst({ where: { id, workout: { userId } } });
  if (!owned) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.workoutExercise.delete({ where: { id } });
    await recordTombstones(tx, userId, "workoutExercise", [id]);
  });
  return NextResponse.json({ ok: true });
}
