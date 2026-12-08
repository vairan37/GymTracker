import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { runSync } from "@/lib/server/sync";
import { syncRequestSchema, type SyncAccountMismatch } from "@/lib/sync/protocol";

// The device's outbox in, the changes since its cursor out — see src/lib/sync/protocol.ts.
export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = syncRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  if (parsed.data.userId && parsed.data.userId !== userId) {
    return NextResponse.json({ error: "account-mismatch", userId } satisfies SyncAccountMismatch, { status: 409 });
  }

  const result = await runSync(prisma, userId, parsed.data);
  if (!result) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
}
