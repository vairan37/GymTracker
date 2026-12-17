import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import type { CreateWorkoutInput } from "@/lib/workoutModel";

// `satisfies`: the validated body must be exactly a CreateWorkoutInput.
const createWorkoutSchema = z.object({
  name: z.string().min(1).max(100),
  date: z.string().datetime().nullable().default(null),
  isTemplate: z.boolean().default(false),
}) satisfies z.ZodType<CreateWorkoutInput>;

export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = createWorkoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { name, date, isTemplate }: CreateWorkoutInput = parsed.data;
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
