import type { JWT } from "next-auth/jwt";
import type { PrismaClient } from "@/generated/prisma";

/**
 * Brings the session of an account waiting for its confirmation up to date:
 * the mark goes once the address is confirmed, and a corrected address
 * replaces the old one. When the database can't tell, it stays waiting
 * (an error thrown here would sign the user out).
 */
export async function refreshPendingToken(prisma: PrismaClient, token: JWT): Promise<JWT> {
  if (typeof token.id !== "string") return token;
  try {
    const user = await prisma.user.findUnique({ where: { id: token.id }, select: { email: true, emailVerified: true } });
    if (!user) return token;
    const { emailPending, ...rest } = token;
    return { ...rest, email: user.email, ...(user.emailVerified ? {} : { emailPending }) };
  } catch {
    return token;
  }
}
