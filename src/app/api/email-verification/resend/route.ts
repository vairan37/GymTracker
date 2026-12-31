import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePendingUserId } from "@/lib/session";
import { sendResponse } from "@/lib/server/emailResponses";
import { ipHashOf } from "@/lib/server/emailLinks";
import { sendVerification } from "@/lib/server/emailVerification";

export async function POST(request: NextRequest) {
  const userId = await requirePendingUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return sendResponse(await sendVerification(prisma, userId, { ipHash: ipHashOf(request.headers) }));
}
