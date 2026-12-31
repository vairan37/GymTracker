import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { sendResponse } from "@/lib/server/emailResponses";
import { ipHashOf } from "@/lib/server/emailLinks";
import { sendResetToAccount } from "@/lib/server/passwordReset";
import { requireUserId } from "@/lib/session";

/**
 * « Mot de passe oublié ? » from the settings: a link to the signed-in
 * account's address, read from the database. The body is never read.
 */
export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const result = await sendResetToAccount(prisma, userId, { ipHash: ipHashOf(request.headers) });
    return result ? sendResponse(result) : NextResponse.json({ error: "unauthorized" }, { status: 401 });
  } catch (err) {
    console.error("[password] reset link refused:", err instanceof Error ? err.name : "unknown");
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
}
