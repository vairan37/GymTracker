import { NextRequest, NextResponse, after } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { fieldErrors, resetPasswordSchema, type FieldErrors } from "@/lib/password";
import { notifyPasswordChanged, resetPassword, type DeadLink } from "@/lib/server/passwordReset";

export type ResetAnswer =
  /** `otherAccount`: this browser is signed in to another one, left as it is. */
  | { state: "changed"; otherAccount: boolean }
  | { state: DeadLink }
  | { error: "invalid"; fields: FieldErrors }
  | { error: "unavailable" };

const answer = (body: ResetAnswer, status: number) => NextResponse.json(body, { status });

/**
 * The new password, from the emailed link. The account is the link's, never
 * the session's. The answers and the logs never hold what was typed.
 */
export async function POST(request: NextRequest) {
  const parsed = resetPasswordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const fields = fieldErrors(parsed.error);
    return Object.keys(fields).length > 0 ? answer({ error: "invalid", fields }, 400) : answer({ state: "invalid" }, 410);
  }
  try {
    // Before the change, which signs this session out when it is the same account's.
    const signedInId = (await auth())?.user?.id;
    const result = await resetPassword(prisma, parsed.data);
    if (result.state !== "changed") return answer({ state: result.state }, 410);
    after(() => notifyPasswordChanged(result.email));
    return answer({ state: "changed", otherAccount: signedInId != null && signedInId !== result.userId }, 200);
  } catch (err) {
    console.error("[password] reset refused:", err instanceof Error ? err.name : "unknown");
    return answer({ error: "unavailable" }, 503);
  }
}
