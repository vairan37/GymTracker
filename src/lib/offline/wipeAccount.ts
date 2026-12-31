import { clearChrono } from "@/lib/chrono";
import { unsubscribeDevice } from "@/lib/push";
import { clearActiveSession } from "@/lib/resumeSession";
import { stopRest } from "@/lib/restTimer";
import { clearUserCaches } from "./cacheNames";
import { getMeta, localDb, syncedTables } from "./db";

/**
 * Erases from this device what belongs to a deleted account, edits not sent
 * included. Those another account left waiting here stay.
 *
 * @returns Whether it was the account in use on the device.
 */
export async function wipeAccount(userId: string): Promise<boolean> {
  const tables = [...syncedTables(), localDb.catalog, localDb.meta];
  const inUse = await localDb.transaction("rw", [...tables, localDb.outbox], async () => {
    const mine = (await getMeta("userId")) === userId;
    await localDb.outbox.filter((e) => e.userId === userId || (mine && e.userId === null)).delete();
    if (mine) await Promise.all(tables.map((t) => t.clear()));
    return mine;
  });
  if (!inUse) return false;
  // Each on its own: one failing doesn't keep the others.
  for (const clear of [stopRest, clearChrono, clearActiveSession, unsubscribeDevice, () => clearUserCaches({ exercises: true })]) {
    try {
      await clear();
    } catch {
      // Nothing of the account's workouts is in there.
    }
  }
  return true;
}

/**
 * Asks the server whether the accounts with data here were deleted, and
 * erases those it says were. Only a plain yes erases: an expired session, an
 * unknown account, an error or no answer change nothing.
 *
 * @returns Whether the account in use was erased.
 */
export async function wipeDeletedAccounts(): Promise<boolean> {
  const owners = (await localDb.outbox.toArray()).map((e) => e.userId);
  const ids = [...new Set([await getMeta("userId"), ...owners])].filter((id) => id != null && id !== "unknown").slice(0, 20);
  if (ids.length === 0) return false;
  let deleted: unknown;
  try {
    const res = await fetch("/api/account/deleted", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
      cache: "no-store",
    });
    if (res.status !== 200) return false;
    deleted = ((await res.json()) as { deleted?: unknown } | null)?.deleted;
  } catch {
    return false;
  }
  if (!Array.isArray(deleted)) return false;
  let inUse = false;
  for (const id of ids) if (deleted.includes(id)) inUse = (await wipeAccount(id!)) || inUse;
  return inUse;
}
