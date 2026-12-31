import type { PrismaClient } from "@/generated/prisma";

/**
 * The ids of the accounts with this address, capitals ignored. The database
 * only keeps exact addresses apart, so older accounts may share one.
 */
export async function accountsWithEmail(prisma: PrismaClient, email: string): Promise<{ id: string; email: string }[]> {
  return prisma.$queryRaw`SELECT "id", "email" FROM "User" WHERE lower("email") = ${email.toLowerCase()}`;
}

/**
 * The account meant by an address typed with or without its capitals: the
 * exact one first. Null when several could be meant.
 */
export async function accountIdOf(prisma: PrismaClient, email: string): Promise<string | null> {
  const found = await accountsWithEmail(prisma, email);
  const exact = found.find((u) => u.email === email);
  return (exact ?? (found.length === 1 ? found[0] : null))?.id ?? null;
}
