import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ clientId: string }> }
) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { clientId } = await params;
  await prisma.setLog.deleteMany({
    where: { clientId, workoutExercise: { workout: { userId } } },
  });
  return NextResponse.json({ ok: true });
}
