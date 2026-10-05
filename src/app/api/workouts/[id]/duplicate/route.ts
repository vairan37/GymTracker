import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { pickSetPlan } from "@/lib/sets";

const duplicateSchema = z.object({
  asTemplate: z.boolean().optional().default(false),
  date: z.string().datetime().nullable().optional(),
  name: z.string().min(1).max(100).optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const parsed = duplicateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { asTemplate, date, name } = parsed.data;

  const source = await prisma.workout.findFirst({
    where: { id, userId },
    include: { exercises: { orderBy: { order: "asc" } } },
  });

  if (!source) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  // Set logs never come along: a duplicate is a fresh, unlogged session.
  const workout = await prisma.workout.create({
    data: {
      userId,
      name: name ?? source.name,
      isTemplate: asTemplate,
      date: date ? new Date(date) : asTemplate ? null : new Date(),
      sourceId: source.id,
      exercises: {
        create: source.exercises.map((we) => ({
          userId,
          exerciseId: we.exerciseId,
          order: we.order,
          ...pickSetPlan(we),
        })),
      },
    },
    include: { exercises: true },
  });

  return NextResponse.json({ workout }, { status: 201 });
}
