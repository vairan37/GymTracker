import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { MAX_PUBLISHED, publishExercise, unpublishExercise } from "@/lib/server/marketplace";

const bodySchema = z.object({ force: z.boolean().optional() });

const REFUSED: Record<string, string> = {
  is_copy: "Un exercice ajouté depuis le marketplace ne peut pas être republié.",
  url_image: "Remplace l'image par un fichier pour publier.",
  no_display_name: "Choisis un pseudo pour publier.",
  limit: `Tu as déjà ${MAX_PUBLISHED} exercices publiés.`,
};

/** Lists the user's own custom exercise on the marketplace (`force` skips the look-alike warning). */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Connecte-toi pour publier un exercice." }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });

  const res = await publishExercise(prisma, userId, id, { force: parsed.data.force });
  if (res.ok) return NextResponse.json({ ok: true });
  if (res.reason === "not_found") return NextResponse.json({ error: "Exercice introuvable." }, { status: 404 });
  if (res.reason === "similar") {
    return NextResponse.json({ error: `Ressemble à « ${res.similarTo} ».`, reason: res.reason, similarTo: res.similarTo }, { status: 409 });
  }
  return NextResponse.json({ error: REFUSED[res.reason], reason: res.reason }, { status: 400 });
}

/** Takes the user's own exercise off the marketplace. */
export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Connecte-toi pour dépublier un exercice." }, { status: 401 });

  const res = await unpublishExercise(prisma, userId, id);
  if (!res.ok) return NextResponse.json({ error: "Exercice introuvable." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
