import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/server/admin";
import { rejectFeatureRequest } from "@/lib/server/feedback";
import { reviewFailure } from "../reviewFailure";

/** Rejects a pending request. Notion is not called. */
export async function POST(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const { id } = await params;

  const res = await rejectFeatureRequest(prisma, id);
  return res.ok ? NextResponse.json({ ok: true }) : reviewFailure(res.reason);
}
