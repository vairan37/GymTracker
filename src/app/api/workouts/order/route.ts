import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";

const orderSchema = z.object({
  /** Every template of the user, in the new order. */
  ids: z.array(z.string().min(1)).min(1).max(500),
});

/** Saves the templates' order from the "Séances" page edit mode. */
export async function PUT(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = orderSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  const ids = [...new Set(parsed.data.ids)];

  const owned = await prisma.workout.count({ where: { id: { in: ids }, userId, isTemplate: true } });
  if (owned !== ids.length) return NextResponse.json({ error: "not found" }, { status: 404 });

  await prisma.$transaction(
    ids.map((id, sortOrder) => prisma.workout.update({ where: { id }, data: { sortOrder } }))
  );
  return NextResponse.json({ ok: true });
}
