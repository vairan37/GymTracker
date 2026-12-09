import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { recordTombstones } from "@/lib/server/tombstones";
import { requireUserId } from "@/lib/session";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ clientId: string }> }
) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const { clientId } = await params;
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.setLog.deleteMany({
      where: { clientId, workoutExercise: { workout: { userId } } },
    });
    if (count > 0) await recordTombstones(tx, userId, "setLog", [clientId]);
  });
  return NextResponse.json({ ok: true });
}
