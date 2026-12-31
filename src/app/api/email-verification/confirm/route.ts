import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { confirmEmail } from "@/lib/server/emailVerification";

const confirmSchema = z.object({ token: z.string().min(1).max(200) });

/** The button of the emailed link's page. No session: the link may be opened on another device. */
export async function POST(request: NextRequest) {
  const parsed = confirmSchema.safeParse(await request.json().catch(() => null));
  const result = parsed.success ? await confirmEmail(prisma, parsed.data.token) : "invalid";
  return NextResponse.json({ result }, { status: result === "confirmed" ? 200 : 410 });
}
