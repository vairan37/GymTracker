import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";

const createWorkoutSchema = z.object({
  name: z.string().min(1).max(100),
  date: z.string().datetime().nullable().optional(),
  isTemplate: z.boolean().optional().default(false),
});

export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = createWorkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { name, date, isTemplate } = parsed.data;
  const workout = await prisma.workout.create({
    data: {
      userId,
      name,
      isTemplate,
      date: date ? new Date(date) : null,
    },
  });

  return NextResponse.json({ workout }, { status: 201 });
}
