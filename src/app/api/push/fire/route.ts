import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { fireRestPush, verifyQStash } from "@/lib/server/push";

const fireSchema = z.object({ subscriptionId: z.string().min(1), url: z.string().regex(/^\/[^/\\]/) });

/**
 * Called by QStash when a rest is over (no user session: excluded from the
 * auth proxy, authenticated by the QStash signature instead).
 */
export async function POST(request: NextRequest) {
  const body = await request.text();
  const ok = await verifyQStash(request.headers.get("upstash-signature"), body);
  if (!ok) return NextResponse.json({ error: "invalid signature" }, { status: 401 });

  let json: unknown;
  try {
    json = JSON.parse(body);
  } catch {
    json = null;
  }
  const parsed = fireSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });

  const result = await fireRestPush(
    parsed.data.subscriptionId,
    request.headers.get("upstash-message-id"),
    parsed.data.url
  );
  return NextResponse.json({ result });
}
