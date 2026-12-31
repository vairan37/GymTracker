import { NextRequest, NextResponse, after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ipHashOf } from "@/lib/server/emailLinks";
import { bookReset, resetRetryIn, sendResetToAddress } from "@/lib/server/passwordReset";

const requestSchema = z.object({ email: z.string().trim().email().max(320) });

/**
 * « Mot de passe oublié ? » from the login page. The answer says nothing of
 * the account: it leaves before the account is even looked up. Only the
 * limit of the caller's own IP shows.
 */
export async function POST(request: NextRequest) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { email } = parsed.data;
  const ipHash = ipHashOf(request.headers);

  try {
    const booking = await bookReset(prisma, { email, ipHash });
    if (!booking) {
      const retryIn = await resetRetryIn(prisma, { ipHash });
      return NextResponse.json({ error: "limited", retryIn }, { status: 429, headers: { "Retry-After": String(retryIn) } });
    }
    after(() => sendResetToAddress(prisma, email, booking));
  } catch (err) {
    console.error("[password] reset request refused:", err instanceof Error ? err.name : "unknown");
    return NextResponse.json({ error: "unavailable" }, { status: 503 });
  }
  return NextResponse.json({ ok: true });
}
