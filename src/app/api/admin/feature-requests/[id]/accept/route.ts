import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/server/admin";
import { feedbackAcceptSchema } from "@/lib/feedback/schema";
import { acceptFeatureRequest } from "@/lib/server/feedback";
import { reviewFailure } from "../reviewFailure";

/** Accepts a request, or retries a failed send: creates its Notion ticket. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const { id } = await params;

  const body = await request.json().catch(() => null);
  const parsed = feedbackAcceptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Demande invalide." }, { status: 400 });
  }

  const res = await acceptFeatureRequest(prisma, id, parsed.data);
  if (res.ok) return NextResponse.json({ notionPageId: res.notionPageId });
  if (res.reason === "notion_error") {
    return NextResponse.json({ error: res.message, notionSyncError: res.message }, { status: 502 });
  }
  return reviewFailure(res.reason);
}
