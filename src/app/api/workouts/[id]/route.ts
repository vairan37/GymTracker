import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

const patchSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  date: z.string().datetime().nullable().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const workout = await prisma.workout.findUnique({
    where: { id },
    include: {
      exercises: {
        orderBy: { order: "asc" },
        include: { exercise: true, setLogs: { orderBy: { setNumber: "asc" } } },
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
  const { id } = await params;
  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { name, date } = parsed.data;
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
  const { id } = await params;
  await prisma.workout.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
