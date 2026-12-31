import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { visibleExercises } from "@/lib/server/customExercises";

/** Target muscles of the exercises the user can see, for the picker's muscle filter. */
export async function GET() {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const rows = await prisma.exercise.findMany({
    where: visibleExercises(userId),
    distinct: ["target"],
    select: { target: true },
    orderBy: { target: "asc" },
  });
  return NextResponse.json({ targets: rows.map((r) => r.target).filter(Boolean) });
}
