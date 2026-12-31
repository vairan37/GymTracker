import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma";
import type { LoginLimit } from "@/lib/loginLimit";
import { addressKey } from "./emailLinks";
import { checkCredentials } from "./password";

/**
 * Sign-in, with a limit on wrong passwords. An address without an account
 * counts like any other: being blocked tells nothing about it.
 */

const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
/** One address from one connection: a stranger's tries don't block its owner elsewhere. */
export const PAIR_LIMIT = { max: 5, windowMs: 15 * MINUTE_MS };
/** One connection, all addresses: wide, a gym's Wi-Fi is shared. */
export const IP_LIMIT = { max: 30, windowMs: 15 * MINUTE_MS };
/** One address, all connections. */
export const ADDRESS_LIMIT = { max: 50, windowMs: 60 * MINUTE_MS };

type Key = { addressHash: string; ipHash: string | null };

/**
 * Counts a try, before the password is looked at. A single statement checks
 * and counts, so tries sent at once can't slip past a limit. One refused
 * isn't recorded: insisting never makes the wait longer.
 */
async function book(prisma: PrismaClient, { addressHash, ipHash }: Key, now: Date): Promise<string | null> {
  const id = randomUUID();
  const since = (windowMs: number) => new Date(now.getTime() - windowMs);
  const counted = await prisma.$executeRaw`
    INSERT INTO "LoginAttempt" ("id", "addressHash", "ipHash", "createdAt")
    SELECT ${id}, ${addressHash}, ${ipHash}, ${now}
    WHERE (SELECT COUNT(*) FROM "LoginAttempt" WHERE "addressHash" = ${addressHash} AND "ipHash" IS ${ipHash} AND "createdAt" > ${since(PAIR_LIMIT.windowMs)}) < ${PAIR_LIMIT.max}
      AND (SELECT COUNT(*) FROM "LoginAttempt" WHERE "ipHash" = ${ipHash} AND "createdAt" > ${since(IP_LIMIT.windowMs)}) < ${IP_LIMIT.max}
      AND (SELECT COUNT(*) FROM "LoginAttempt" WHERE "addressHash" = ${addressHash} AND "createdAt" > ${since(ADDRESS_LIMIT.windowMs)}) < ${ADDRESS_LIMIT.max}`;
  return counted === 1 ? id : null;
}

/** What blocks, and for how long. The connection first: a new password doesn't free it. */
async function limitOf(prisma: PrismaClient, { addressHash, ipHash }: Key, now: Date): Promise<LoginLimit> {
  // Seconds until the oldest of the last `max` tries leaves the window; 0 under the limit.
  const wait = async (where: Partial<Key>, { max, windowMs }: typeof PAIR_LIMIT) => {
    const last = await prisma.loginAttempt.findMany({
      where: { ...where, createdAt: { gt: new Date(now.getTime() - windowMs) } },
      orderBy: { createdAt: "desc" },
      take: max,
      select: { createdAt: true },
    });
    return last.length < max ? 0 : Math.ceil((last[max - 1].createdAt.getTime() + windowMs - now.getTime()) / 1000);
  };
  const [ip, pair, address] = await Promise.all([
    ipHash ? wait({ ipHash }, IP_LIMIT) : 0,
    wait({ addressHash, ipHash }, PAIR_LIMIT),
    wait({ addressHash }, ADDRESS_LIMIT),
  ]);
  return ip > 0 ? { by: "ip", retryIn: ip } : { by: "address", retryIn: Math.max(1, pair, address) };
}

export type LoginResult =
  | { ok: true; user: NonNullable<Awaited<ReturnType<typeof checkCredentials>>> }
  | { ok: false; limit?: LoginLimit };

/** Opens the account these credentials are for, unless there were too many wrong ones. */
export async function logIn(
  prisma: PrismaClient,
  credentials: unknown,
  ipHash: string | null,
  now = new Date()
): Promise<LoginResult> {
  const parsed = z.object({ email: z.string().email(), password: z.string() }).safeParse(credentials);
  if (!parsed.success) return { ok: false };
  const key = { addressHash: addressKey(parsed.data.email), ipHash };

  await purgeLoginAttempts(prisma, now);
  const id = await book(prisma, key, now);
  if (!id) return { ok: false, limit: await limitOf(prisma, key, now) };

  const user = await checkCredentials(prisma, parsed.data);
  if (!user) return { ok: false };
  // Addresses are counted in lower case but accounts aren't unique that way:
  // anyone can sign up as "Someone@x.com" and open it unconfirmed. That must
  // not reset the count of someone@x.com.
  await prisma.loginAttempt.deleteMany({ where: user.emailPending ? { id } : key });
  return { ok: true, user };
}

/** Drops the tries no limit looks at any more. */
export const purgeLoginAttempts = (prisma: PrismaClient, now = new Date()) =>
  prisma.loginAttempt.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - DAY_MS) } } });
