import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { accountFolder, cleanDeletedAccounts, deleteAccountFiles, type FileStore } from "./accountFiles";

const ID = "caaaaaaaaaaaaaaaaaaaaaaaa";
const OTHER = "cbbbbbbbbbbbbbbbbbbbbbbbb";
const DAY = 24 * 60 * 60 * 1000;
const INVALID = ["", " ", "/", ".", "..", "undefined", "null", "a", `${ID}/`, `${ID}\n`, ` ${ID}`, `../${ID}`, ID.slice(0, -1), `${ID}a`, ID.toUpperCase(), undefined, null, 0, {}, [ID]];

let db: Awaited<ReturnType<typeof createTestDb>>;
let files: string[];
let store: { list: ReturnType<typeof vi.fn>; del: ReturnType<typeof vi.fn> } & FileStore;
beforeEach(async () => {
  db = await createTestDb();
  files = [`exercises/${ID}/a.webp`, `exercises/${ID}/b.webp`, `exercises/${OTHER}/a.webp`, "exercises/x.webp", `exercises/${ID}2/a.webp`];
  // Two files a page, like a store with more than one.
  store = {
    list: vi.fn(async ({ prefix, cursor }: { prefix: string; cursor?: string }) => {
      const all = files.filter((f) => f.startsWith(prefix));
      const from = Number(cursor ?? 0);
      return { blobs: all.slice(from, from + 1).map((pathname) => ({ pathname, url: `https://s.test/${pathname}` })), hasMore: from + 1 < all.length, cursor: String(from + 1) };
    }),
    del: vi.fn(async (urls: string[]) => void (files = files.filter((f) => !urls.includes(`https://s.test/${f}`)))),
  } as never;
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(async () => {
  vi.restoreAllMocks();
  await db.cleanup();
});
const deleted = (id: string, deletedAt = new Date(), filesDeletedAt: Date | null = null) =>
  db.prisma.deletedAccount.create({ data: { id, deletedAt, filesDeletedAt } });

describe("accountFolder", () => {
  it("is exactly the account's folder, final slash included", () => {
    expect(accountFolder(ID)).toBe(`exercises/${ID}/`);
  });
  it.each(INVALID.map((id) => [JSON.stringify(id) ?? "undefined", id]))("refuses %s", (_, id) => {
    expect(() => accountFolder(id as string)).toThrow();
  });
});

describe("deleteAccountFiles", () => {
  it("empties that folder only, every page of it", async () => {
    await deleted(ID);
    await deleteAccountFiles(db.prisma, ID, store);
    expect(files).toEqual([`exercises/${OTHER}/a.webp`, "exercises/x.webp", `exercises/${ID}2/a.webp`]);
    for (const [options] of store.list.mock.calls) expect(options.prefix).toBe(`exercises/${ID}/`);
    expect((await db.prisma.deletedAccount.findUnique({ where: { id: ID } }))?.filesDeletedAt).not.toBeNull();
  });

  it("never reaches the store with an invalid id", async () => {
    for (const id of INVALID) await expect(deleteAccountFiles(db.prisma, id as string, store)).rejects.toThrow();
    expect(store.list).not.toHaveBeenCalled();
    expect(store.del).not.toHaveBeenCalled();
  });

  it("touches nothing for an account not deleted, or still there", async () => {
    await expect(deleteAccountFiles(db.prisma, ID, store)).rejects.toThrow();
    await deleted(ID);
    await db.prisma.user.create({ data: { id: ID, email: "a@t.fr", passwordHash: "x" } });
    await expect(deleteAccountFiles(db.prisma, ID, store)).rejects.toThrow();
    expect(store.list).not.toHaveBeenCalled();
  });

  it("deletes nothing when the store answers with a file from elsewhere", async () => {
    await deleted(ID);
    store.list.mockResolvedValueOnce({ blobs: [{ pathname: `exercises/${OTHER}/a.webp`, url: "https://s.test/z" }], hasMore: false });
    await expect(deleteAccountFiles(db.prisma, ID, store)).rejects.toThrow("outside");
    expect(store.del).not.toHaveBeenCalled();
  });
});

describe("cleanDeletedAccounts", () => {
  it("retries what is left, one failure not stopping the others, and forgets ids after a year", async () => {
    const now = new Date("2028-01-10T00:00:00Z");
    const ago = (days: number) => new Date(now.getTime() - days * DAY);
    const old = "cdddddddddddddddddddddddd", oldLeft = "ceeeeeeeeeeeeeeeeeeeeeeee", kept = "cffffffffffffffffffffffff";
    await deleted(ID, ago(10));
    await deleted("invalide", ago(10));
    await deleted(old, ago(366), ago(366));
    await deleted(oldLeft, ago(366));
    await deleted(kept, ago(364), ago(364));
    store.list.mockImplementationOnce(async () => { throw new Error("down"); });
    expect(await cleanDeletedAccounts(db.prisma, store, now)).toMatchObject({ failed: 2 });
    expect(await cleanDeletedAccounts(db.prisma, store, now)).toMatchObject({ failed: 1 });
    expect(files).not.toContain(`exercises/${ID}/a.webp`);
    expect(files).toContain(`exercises/${OTHER}/a.webp`);
    expect((await db.prisma.deletedAccount.findMany()).map((d) => d.id).sort()).toEqual([ID, kept, "invalide"].sort());
  });

  it("looks again at a folder emptied just now: an upload may have landed since", async () => {
    await deleted(ID, new Date(), new Date());
    await cleanDeletedAccounts(db.prisma, store);
    expect(files).not.toContain(`exercises/${ID}/a.webp`);
  });
});
