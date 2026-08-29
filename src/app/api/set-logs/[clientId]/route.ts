import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ clientId: string }> }
) {
  const { clientId } = await params;
  await prisma.setLog.deleteMany({ where: { clientId } });
  return NextResponse.json({ ok: true });
}
