import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { isAdminEmail } from "@/lib/admin";

/**
 * The signed-in admin's user id, or `null`. The email is read again from the
 * database, never trusted from the session token: the token's `isAdmin` only
 * drives the UI and the proxy. Call it in every admin page and route.
 */
export async function requireAdmin(): Promise<string | null> {
  const userId = await requireUserId();
  if (!userId) return null;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  return user && isAdminEmail(user.email) ? userId : null;
}
