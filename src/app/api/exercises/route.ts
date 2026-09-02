import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const q = params.get("q")?.trim();
  const category = params.get("category");
  const equipment = params.get("equipment");
  const target = params.get("target");
  const bodyPart = params.get("bodyPart");
  const bodyParts = bodyPart ? bodyPart.split(",").filter(Boolean) : null;
  const limit = Math.min(Number(params.get("limit")) || 50, 500);

  const where: Prisma.ExerciseWhereInput = {
    ...(q ? { name: { contains: q } } : {}),
    ...(category ? { category } : {}),
    ...(equipment ? { equipment } : {}),
    ...(target ? { target } : {}),
    ...(bodyParts ? { bodyPart: { in: bodyParts } } : {}),
  };

  const dbStart = Date.now();
  const exercises = await prisma.exercise.findMany({
    where,
    orderBy: { name: "asc" },
    take: limit,
    select: {
      id: true,
      name: true,
      category: true,
      bodyPart: true,
      equipment: true,
      target: true,
      image: true,
    },
  });
  const dbMs = Date.now() - dbStart;

  return NextResponse.json({ exercises }, { headers: { "Server-Timing": `db;dur=${dbMs}` } });
}
