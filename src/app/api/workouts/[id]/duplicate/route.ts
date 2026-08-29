import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

const duplicateSchema = z.object({
  asTemplate: z.boolean().optional().default(false),
  date: z.string().datetime().nullable().optional(),
  name: z.string().min(1).max(100).optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const parsed = duplicateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }
  const { asTemplate, date, name } = parsed.data;

  const source = await prisma.workout.findUnique({
    where: { id },
    include: { exercises: { orderBy: { order: "asc" } } },
  });

  if (!source) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  // Set logs never come along: a duplicate is a fresh, unlogged session.
  const workout = await prisma.workout.create({
    data: {
      name: name ?? source.name,
      isTemplate: asTemplate,
      date: date ? new Date(date) : asTemplate ? null : new Date(),
      sourceId: source.id,
      exercises: {
        create: source.exercises.map((we) => ({
          exerciseId: we.exerciseId,
          order: we.order,
          plannedSets: we.plannedSets,
        })),
      },
    },
    include: { exercises: true },
  });

  return NextResponse.json({ workout }, { status: 201 });
}
