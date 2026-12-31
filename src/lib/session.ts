import { redirect } from "next/navigation";
import { auth } from "@/auth";

/**
 * The signed-in user's id, read from the session cookie.
 *
 * @returns The user id, or `null` without a valid session, or while the
 * account's address isn't confirmed: API routes answer 401 on `null`. A
 * non-null id is not proof the user still exists in the database (see
 * `runSync`).
 */
export async function requireUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.emailPending ? null : (session?.user?.id ?? null);
}

/** The id of a signed-in account still waiting for its confirmation, else `null`. */
export async function requirePendingUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.emailPending ? session.user.id : null;
}

/**
 * For every page of the app: the user's id, or a redirect to the login page,
 * or to the waiting screen until the address is confirmed. The proxy does it
 * first, from the cookie; it doesn't run under `next dev`.
 */
export async function requirePageUserId(loginPath = "/login"): Promise<string> {
  const session = await auth();
  if (session?.user?.emailPending) redirect("/verify-email");
  if (!session?.user?.id) redirect(loginPath);
  return session.user.id;
}
