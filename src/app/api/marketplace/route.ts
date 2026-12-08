import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { searchMarketplace } from "@/lib/server/marketplace";
import { parsePickerFilters } from "@/lib/pickerFilters";

/** Marketplace exercises the user could add, for the exercise picker (`?q=&zone=&equip=`). */
export async function GET(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Connecte-toi." }, { status: 401 });
  const params = request.nextUrl.searchParams;
  const q = (params.get("q") ?? "").slice(0, 100);
  return NextResponse.json({ exercises: await searchMarketplace(prisma, userId, q, parsePickerFilters(params)) });
}
