import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requirePendingUserId, requireUserId } from "@/lib/session";
import { runSync } from "@/lib/server/sync";
import { readSyncRequest, type SyncAccountMismatch } from "@/lib/sync/protocol";

// The device's outbox in, the changes since its cursor out — see src/lib/sync/protocol.ts.
export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) {
    // Not an expired session: the device keeps its edits and waits.
    return (await requirePendingUserId())
      ? NextResponse.json({ error: "email-unverified" }, { status: 403 })
      : NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const read = readSyncRequest(await request.json().catch(() => null));
  if (!read) {
    console.error("[sync] unreadable request");
    return NextResponse.json({ error: "invalid-request" }, { status: 400 });
  }
  // The field and the reason, never the value: a note is private.
  for (const r of read.rejected) console.error("[sync] op refused", r);

  if (read.request.userId && read.request.userId !== userId) {
    return NextResponse.json({ error: "account-mismatch", userId } satisfies SyncAccountMismatch, { status: 409 });
  }

  const result = await runSync(prisma, userId, read.request);
  if (!result) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return NextResponse.json({ ...result, rejected: read.rejected }, { headers: { "Cache-Control": "no-store" } });
}
