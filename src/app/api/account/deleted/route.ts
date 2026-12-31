import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { deletedAmong } from "@/lib/server/deleteAccount";

const askSchema = z.object({ ids: z.array(z.string().min(1).max(64)).min(1).max(20) });

/**
 * Asked by a device whose session is refused: were the accounts it holds
 * data of deleted? Without a session, there is none left to have. The ids
 * are random and the answer says nothing else.
 */
export async function POST(request: NextRequest) {
  const parsed = askSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  return NextResponse.json({ deleted: await deletedAmong(prisma, parsed.data.ids) }, { headers: { "Cache-Control": "no-store" } });
}
