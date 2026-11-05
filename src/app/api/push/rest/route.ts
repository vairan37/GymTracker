import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/lib/session";
import { cancelRestPush, scheduleRestPush } from "@/lib/server/push";

const MAX_REST_MS = 15 * 60 * 1000;

const scheduleSchema = z.object({
  endpoint: z.url(),
  endAt: z.number().int().positive(),
  // In-app path only: it becomes the notification's tap target.
  url: z.string().regex(/^\/[^/\\]/),
});

/** Schedules the "rest over" push of this device's running timer. */
export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = scheduleSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { endpoint, endAt, url } = parsed.data;
  if (endAt <= Date.now() || endAt - Date.now() > MAX_REST_MS) {
    return NextResponse.json({ error: "out-of-range" }, { status: 400 });
  }

  const result = await scheduleRestPush(userId, endpoint, endAt, url);
  return NextResponse.json(result, { status: result.scheduled ? 200 : 503 });
}

/** Timer skipped or session over: drop the pending push. */
export async function DELETE(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = z.object({ endpoint: z.url() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });

  await cancelRestPush(userId, parsed.data.endpoint);
  return NextResponse.json({ ok: true });
}
