import { NextRequest, NextResponse, after } from "next/server";
import { auth, signIn } from "@/auth";
import { prisma } from "@/lib/db";
import { changePasswordSchema, fieldErrors } from "@/lib/password";
import { changePassword } from "@/lib/server/password";
import { notifyPasswordChanged } from "@/lib/server/passwordReset";
import { refusalResponse, refuse } from "@/lib/server/passwordResponses";
import { requireUserId } from "@/lib/session";

/** Changes the password. The answers and the logs never hold what was typed. */
export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return refuse(401, { error: "unauthorized" });

  const parsed = changePasswordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, { error: "invalid", fields: fieldErrors(parsed.error) });

  let result: Awaited<ReturnType<typeof changePassword>>;
  try {
    const version = (await auth())?.user.sessionVersion ?? 0;
    result = await changePassword(prisma, { userId, version }, parsed.data);
  } catch (err) {
    console.error("[password] change refused:", err instanceof Error ? err.name : "unknown");
    return refuse(503, { error: "unavailable" });
  }
  if (!result.ok) return refusalResponse(result);

  const { email } = result;
  after(() => notifyPasswordChanged(email));

  // The change signed every session out: this device gets a new one with the answer.
  const signedIn = await signIn("credentials", { email, password: parsed.data.next, redirect: false }).then(
    () => true,
    () => false // the password is changed all the same: the device signs in again
  );
  return NextResponse.json({ signedIn });
}
