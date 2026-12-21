import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { catalogExercises } from "@/lib/server/catalog";

/** The offline picker's catalogue, kept on the device (src/lib/offline/catalog.ts). */
export async function GET() {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ exercises: await catalogExercises(prisma, userId) });
}
