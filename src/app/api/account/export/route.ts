import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { exportAccount } from "@/lib/server/accountExport";
import { requireUserId } from "@/lib/session";

/** The signed-in account's data, as a JSON file. */
export async function GET() {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const data = await exportAccount(prisma, userId);
  if (!data) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="gymtracker-${data.exportedAt.toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
