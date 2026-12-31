import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requirePendingUserId } from "@/lib/session";
import { sendResponse } from "@/lib/server/emailResponses";
import { ipHashOf } from "@/lib/server/emailLinks";
import { changePendingEmail } from "@/lib/server/emailVerification";

const addressSchema = z.object({ email: z.string().email() });

/** Corrects the address typed at signup, before it is confirmed. */
export async function POST(request: NextRequest) {
  const userId = await requirePendingUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = addressSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  return sendResponse(await changePendingEmail(prisma, userId, parsed.data.email, { ipHash: ipHashOf(request.headers) }));
}
