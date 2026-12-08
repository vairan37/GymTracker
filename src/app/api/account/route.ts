import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { isSecondaryColor } from "@/lib/theme";
import { setDisplayName } from "@/lib/server/displayName";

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

  // The display name has its own rules (unique, kept while publishing).
  if (body && typeof body === "object" && "displayName" in body) {
    const raw = body.displayName;
    if (raw !== null && typeof raw !== "string") {
      return NextResponse.json({ error: "Pseudo invalide." }, { status: 400 });
    }
    const res = await setDisplayName(prisma, userId, raw);
    if (!res.ok) {
      const [error, status] =
        res.reason === "taken"
          ? ["Ce pseudo est déjà pris.", 409]
          : res.reason === "required_while_published"
            ? ["Garde un pseudo tant que tu as des exercices publiés.", 400]
            : [res.message, 400];
      return NextResponse.json({ error }, { status });
    }
    return NextResponse.json({ displayName: res.displayName });
  }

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
