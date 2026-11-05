import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { isSecondaryColor } from "@/lib/theme";

const patchSchema = z.object({
  units: z.enum(["kg", "lb"]).optional(),
  weeklyGoal: z.number().int().min(1).max(7).optional(),
  secondaryColor: z.string().refine(isSecondaryColor).optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
  bodyWeightKg: z.number().min(0).nullable().optional(),
  weightStepKg: z.number().min(0.1).max(25).optional(),
  restSeconds: z.number().int().min(0).max(600).optional(),
});

export async function PATCH(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const user = await prisma.user.update({
    where: { id: userId },
    data: parsed.data,
    select: {
      units: true,
      weeklyGoal: true,
      secondaryColor: true,
      theme: true,
      bodyWeightKg: true,
      weightStepKg: true,
      restSeconds: true,
    },
  });

  return NextResponse.json({ user });
}
