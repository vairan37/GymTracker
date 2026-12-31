import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { blobStore, cleanDeletedAccounts } from "@/lib/server/accountFiles";
import { purgeLoginAttempts } from "@/lib/server/loginAttempts";

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Called once a day by Vercel (vercel.json, production only), with
 * CRON_SECRET: finishes deleting the images of deleted accounts, and drops
 * the old sign-in tries.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  await purgeLoginAttempts(prisma);
  const store = blobStore();
  if (!store) return NextResponse.json({ error: "no file store" }, { status: 503 });
  const result = await cleanDeletedAccounts(prisma, store);
  return NextResponse.json(result, { status: result.failed > 0 ? 500 : 200 });
}
