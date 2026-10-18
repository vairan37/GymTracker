import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/session";
import { buildStatsDataset } from "@/lib/server/statsDataset";

/**
 * The signed-in user's stats snapshot. The device stores it in IndexedDB
 * (see src/lib/offline/statsSnapshot.ts) — never in an HTTP cache, since
 * the URL is the same for every user.
 */
export async function GET() {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const dataset = await buildStatsDataset(userId);
  if (!dataset) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  return NextResponse.json(dataset, { headers: { "Cache-Control": "private, no-store" } });
}
