import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { reportExercise } from "@/lib/server/marketplace";

/** Flags another user's listed exercise (once per user). */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Connecte-toi pour signaler un exercice." }, { status: 401 });

  const res = await reportExercise(prisma, userId, id);
  if (res.ok) return NextResponse.json({ ok: true });
  if (res.reason === "own") return NextResponse.json({ error: "C'est ton exercice." }, { status: 400 });
  return NextResponse.json({ error: "Exercice introuvable." }, { status: 404 });
}
