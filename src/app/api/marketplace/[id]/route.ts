import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { getMarketplaceExercise } from "@/lib/server/marketplace";

/** A listed exercise's sheet (or the user's own published one), for the pickers' « i ». */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Connecte-toi." }, { status: 401 });
  const detail = await getMarketplaceExercise(prisma, userId, id);
  if (!detail) return NextResponse.json({ error: "Exercice introuvable." }, { status: 404 });
  return NextResponse.json({ exercise: detail });
}
