import { NextRequest, NextResponse, after } from "next/server";
import { auth, signIn } from "@/auth";
import { prisma } from "@/lib/db";
import { changePasswordSchema, fieldErrors, type FieldErrors } from "@/lib/password";
import { changePassword, type ChangePasswordResult } from "@/lib/server/password";
import { notifyPasswordChanged } from "@/lib/server/passwordReset";
import { requireUserId } from "@/lib/session";

export type ChangePasswordError = { error: string; fields?: FieldErrors; retryIn?: number };

const refuse = (status: number, body: ChangePasswordError) => NextResponse.json(body, { status });

/** Changes the password. The answers and the logs never hold what was typed. */
export async function POST(request: NextRequest) {
  const userId = await requireUserId();
  if (!userId) return refuse(401, { error: "unauthorized" });

  const parsed = changePasswordSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return refuse(400, { error: "invalid", fields: fieldErrors(parsed.error) });

  let result: ChangePasswordResult;
  try {
    const version = (await auth())?.user.sessionVersion ?? 0;
    result = await changePassword(prisma, { userId, version }, parsed.data);
  } catch (err) {
    console.error("[password] change refused:", err instanceof Error ? err.name : "unknown");
    return refuse(503, { error: "unavailable" });
  }
  if (!result.ok) {
    switch (result.reason) {
      case "signed-out":
        return refuse(401, { error: "unauthorized" });
      case "wrong-password":
        return refuse(400, { error: "invalid", fields: { current: "Mot de passe actuel incorrect." } });
      case "limited":
        return NextResponse.json({ error: "limited", retryIn: result.retryIn } satisfies ChangePasswordError, {
          status: 429,
          headers: { "Retry-After": String(result.retryIn) },
        });
    }
  }

  const { email } = result;
  after(() => notifyPasswordChanged(email));

  // The change signed every session out: this device gets a new one with the answer.
  const signedIn = await signIn("credentials", { email, password: parsed.data.next, redirect: false }).then(
    () => true,
    () => false // the password is changed all the same: the device signs in again
  );
  return NextResponse.json({ signedIn });
}
