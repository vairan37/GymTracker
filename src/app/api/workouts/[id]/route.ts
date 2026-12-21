import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { recordTombstones } from "@/lib/server/tombstones";
import { requireUserId } from "@/lib/session";
import type { UpdateWorkoutInput } from "@/lib/workoutModel";

// `satisfies`: the validated body must be an UpdateWorkoutInput.
const patchSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  date: z.string().datetime().nullable().optional(),
}) satisfies z.ZodType<UpdateWorkoutInput>;

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const workout = await prisma.workout.findFirst({
    where: { id, userId },
    include: {
      exercises: {
        orderBy: { order: "asc" },
        include: { exercise: true, setLogs: { orderBy: [{ setNumber: "asc" }, { dropIndex: "asc" }] } },
      },
    },
  });

  if (!workout) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  return NextResponse.json({ workout });
}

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

  const owned = await prisma.workout.findFirst({ where: { id, userId } });
  if (!owned) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  const { name, date }: UpdateWorkoutInput = parsed.data;
  const workout = await prisma.workout.update({
    where: { id },
    data: {
      ...(name !== undefined ? { name } : {}),
      ...(date !== undefined ? { date: date ? new Date(date) : null } : {}),
    },
  });

  return NextResponse.json({ workout });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const owned = await prisma.workout.findFirst({ where: { id, userId } });
  if (!owned) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.workout.delete({ where: { id } });
    await recordTombstones(tx, userId, "workout", [id]);
  });
  return NextResponse.json({ ok: true });
}
