import { auth } from "@/auth";

/** Returns the current session's user id, or null if there's no active session. */
export async function requireUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id ?? null;
}
