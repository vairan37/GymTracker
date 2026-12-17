import { auth } from "@/auth";

/**
 * The signed-in user's id, read from the session cookie.
 *
 * @returns The user id, or `null` without a valid session: API routes answer
 * 401 on `null`. A non-null id is not proof the user still exists in the
 * database (see `runSync`).
 */
export async function requireUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}
