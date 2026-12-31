import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkResetLink, type DeadLink } from "@/lib/server/passwordReset";

const checkSchema = z.object({ token: z.string().min(1).max(200) });

export type ResetCheck = { state: "valid"; email: string } | { state: DeadLink };

/** The emailed link's page, on opening: what the link is worth, and whose account it is. Uses nothing up. */
export async function POST(request: NextRequest) {
  const parsed = checkSchema.safeParse(await request.json().catch(() => null));
  const link = parsed.success ? await checkResetLink(prisma, parsed.data.token) : ({ state: "invalid" } as const);
  const body: ResetCheck = link.state === "valid" ? { state: "valid", email: link.email } : { state: link.state };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
