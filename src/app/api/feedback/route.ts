import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { DAILY_LIMIT } from "@/lib/feedback/constants";
import { feedbackCreateSchema } from "@/lib/feedback/schema";
import { createFeatureRequest } from "@/lib/server/feedback";

/** A signed-in user's feature request, stored as pending for the admin. */
export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Connecte-toi pour envoyer une demande." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = feedbackCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Demande invalide." }, { status: 400 });
  }

  const res = await createFeatureRequest(prisma, userId, parsed.data);
  if (!res.ok) {
    return NextResponse.json(
      { error: `Tu as déjà envoyé ${DAILY_LIMIT} demandes ces dernières 24 h. Réessaie demain.` },
      { status: 429 }
    );
  }
  return NextResponse.json({ id: res.id }, { status: 201 });
}
