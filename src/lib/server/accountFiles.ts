import { del, list } from "@vercel/blob";
import type { PrismaClient } from "@/generated/prisma";

/**
 * The images a deleted account had uploaded. Everything here refuses rather
 * than guesses: a wrong folder would erase other accounts' images.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long the id of a deleted account is kept, for its other devices to learn it. */
export const DELETED_ACCOUNT_KEPT_MS = 365 * DAY_MS;
/** Folders emptied less than this long ago are looked at again: an upload may have been under way. */
const RECHECK_MS = 2 * DAY_MS;
const DELETE_BATCH = 100;

export type FileStore = {
  list(options: { prefix: string; cursor?: string }): Promise<{
    blobs: { url: string; pathname: string }[];
    hasMore: boolean;
    cursor?: string;
  }>;
  del(urls: string[]): Promise<void>;
};

/** Vercel Blob, or null where it isn't configured (on a computer). */
export const blobStore = (): FileStore | null => (process.env.BLOB_READ_WRITE_TOKEN ? { list, del } : null);

/**
 * The folder of one account's uploads: "exercises/<id>/", final slash included.
 *
 * @throws When the id isn't exactly one of ours (a cuid).
 */
export function accountFolder(userId: string): string {
  if (typeof userId !== "string" || !/^c[a-z0-9]{24}(?!\n)$/.test(userId)) throw new Error("not an account id");
  return `exercises/${userId}/`;
}

/**
 * Empties a deleted account's folder, but for an image another account still
 * shows, and records it.
 *
 * @throws When the id is invalid, the account wasn't deleted, or the store
 *   fails: nothing is recorded then, and the daily run tries again.
 */
export async function deleteAccountFiles(prisma: PrismaClient, userId: string, store: FileStore, now = new Date()) {
  const folder = accountFolder(userId);
  const [deleted, alive] = await Promise.all([
    prisma.deletedAccount.findUnique({ where: { id: userId } }),
    prisma.user.findUnique({ where: { id: userId }, select: { id: true } }),
  ]);
  if (!deleted || alive) throw new Error("account not deleted");

  const urls: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await store.list({ prefix: folder, cursor });
    // The store's own filter isn't taken on trust.
    if (page.blobs.some((b) => !b.pathname.startsWith(folder))) throw new Error("file outside the folder");
    urls.push(...page.blobs.map((b) => b.url));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);

  for (let i = 0; i < urls.length; i += DELETE_BATCH) {
    const batch = urls.slice(i, i + DELETE_BATCH);
    const [custom, exercises] = await Promise.all([
      prisma.customExercise.findMany({ where: { imageUrl: { in: batch } }, select: { imageUrl: true } }),
      prisma.exercise.findMany({
        where: { OR: [{ image: { in: batch } }, { gifUrl: { in: batch } }] },
        select: { image: true, gifUrl: true },
      }),
    ]);
    const used = new Set([...custom.map((c) => c.imageUrl), ...exercises.flatMap((e) => [e.image, e.gifUrl])]);
    const free = batch.filter((url) => !used.has(url));
    if (free.length > 0) await store.del(free);
  }
  await prisma.deletedAccount.update({ where: { id: userId }, data: { filesDeletedAt: now } });
}

/**
 * The daily run: the folders still to empty, then the ids kept long enough.
 * Can run twice, or late, without harm.
 */
export async function cleanDeletedAccounts(prisma: PrismaClient, store: FileStore, now = new Date()) {
  const rows = await prisma.deletedAccount.findMany({
    where: { OR: [{ filesDeletedAt: null }, { deletedAt: { gt: new Date(now.getTime() - RECHECK_MS) } }] },
    select: { id: true },
  });
  let failed = 0;
  for (const { id } of rows) {
    try {
      await deleteAccountFiles(prisma, id, store, now);
    } catch (err) {
      failed++;
      console.error("[account] files not deleted, tried again tomorrow:", id, err instanceof Error ? err.name : "unknown");
    }
  }
  const { count: forgotten } = await prisma.deletedAccount.deleteMany({
    where: { filesDeletedAt: { not: null }, deletedAt: { lt: new Date(now.getTime() - DELETED_ACCOUNT_KEPT_MS) } },
  });
  return { emptied: rows.length - failed, failed, forgotten };
}
