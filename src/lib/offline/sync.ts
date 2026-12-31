import type { Table } from "dexie";
import {
  localDb,
  getMeta,
  syncedTables,
  removeWorkoutLocally,
  removeWorkoutExerciseLocally,
  type LocalSetLog,
  type OutboxEntry,
} from "./db";
import { wipeDeletedAccounts } from "./wipeAccount";
import { warmOfflinePages } from "./warmPages";
import { refreshCatalog } from "./catalog";
import { clearActiveSession } from "@/lib/resumeSession";
import { stopRest } from "@/lib/restTimer";
import { SLOW_SYNC_MS, SYNC_TIMEOUT_MS, markNetworkOk, markNetworkSlow } from "./network";
import {
  SYNC_MAX_OPS,
  opKey,
  type SyncAccountMismatch,
  type SyncOp,
  type SyncResponse,
} from "@/lib/sync/protocol";

/**
 * The sync engine: pushes the outbox to /api/sync and merges what the
 * server sends back into IndexedDB. Incremental by default (rows changed
 * since the cursor); a full resync when there's no cursor yet, when the
 * local schema changed, or on demand ("Resynchroniser" in the settings).
 */

export type SyncState = "idle" | "syncing" | "offline" | "unauthorized" | "unverified" | "account-deleted" | "error";

type Status = {
  state: SyncState;
  lastSyncedAt: string | null;
  /** The HTTP status behind an "error", null when it isn't one. */
  errorCode: number | null;
  /** Edits the server refused in the last round: they wait here, the others went through. */
  rejected: { count: number; field: string } | null;
};

const INITIAL: Status = { state: "idle", lastSyncedAt: null, errorCode: null, rejected: null };
let status: Status = INITIAL;
const listeners = new Set<() => void>();
function setStatus(next: Partial<Status>) {
  status = { ...status, ...next };
  listeners.forEach((l) => l());
}

/** For useSyncExternalStore. */
export const syncStatus = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  get: () => status,
  getServer: (): Status => INITIAL,
};

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`sync ${status}`);
  }
}

let running: Promise<void> | null = null;
let again: { full: boolean } | null = null;

/**
 * Syncs now. A call while a sync runs schedules one more round after it
 * (a write made mid-sync is pushed without waiting for the next trigger).
 *
 * @param full - Drop the cursor and fetch everything (account switch,
 *   local schema change).
 * @returns Resolves once this round and any queued one are done. It doesn't
 *   reject on a network or server error: the outcome is in the sync status
 *   (offline, error, unauthorized).
 */
export function syncNow({ full = false }: { full?: boolean } = {}): Promise<void> {
  if (running) {
    again = { full: full || (again?.full ?? false) };
    return running;
  }
  running = (async () => {
    try {
      await syncRound(full);
      while (again) {
        const next = again;
        again = null;
        await syncRound(next.full);
      }
    } finally {
      running = null;
    }
  })();
  return running;
}

/**
 * Runs `work` once the sync under way is over, the next ones waiting until it
 * ends. For a change of session: the answer to a sync sent with the old
 * cookie would bring that cookie back.
 */
export async function withSyncPaused<T>(work: () => Promise<T>): Promise<T> {
  while (running) await running;
  const result = work();
  running = result.then(
    () => {},
    () => {}
  );
  try {
    return await result;
  } finally {
    running = null;
    if (again) {
      const next = again;
      again = null;
      void syncNow(next);
    }
  }
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** After a local write: syncs shortly, batching writes made in a burst. */
export function requestSync() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncNow();
  }, 300);
}

async function syncRound(forceFull: boolean) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    setStatus({ state: "offline" });
    return;
  }
  setStatus({ state: "syncing" });
  try {
    let full = forceFull || (await needsFullResync());
    let rejected: Status["rejected"] = null;
    // At least one request (the pull); more while the outbox has entries.
    for (let i = 0; i < 50; i++) {
      const userId = (await getMeta("userId")) ?? null;
      const entries = await pushableEntries(userId);
      const batch = takeBatch(entries);
      const ops = await toOps(batch);
      const since = full ? null : ((await getMeta("lastSyncedAt")) ?? null);

      const reply = await post({ userId, since, ops });
      if (reply === "network") {
        setStatus({ state: "offline" });
        return;
      }
      const { res, body } = reply;
      // Session expired: the proxy redirects to /login (or the route answers 401).
      if (res.status === 401 || res.redirected || !res.headers.get("content-type")?.includes("json")) {
        setStatus({ state: "unauthorized" });
        // Signed out: no island back to the session, nor its rest timer.
        clearActiveSession();
        stopRest();
        // Or the account was deleted, from another device: then its copy here goes too.
        if (await wipeDeletedAccounts()) setStatus({ ...INITIAL, state: "account-deleted" });
        return;
      }
      // Address not confirmed yet: everything stays here until it is.
      if (res.status === 403 && (body as { error?: string } | null)?.error === "email-unverified") {
        setStatus({ state: "unverified" });
        return;
      }
      if (res.status === 409) {
        await switchAccount((body as SyncAccountMismatch).userId);
        full = true;
        continue;
      }
      if (!res.ok) throw new HttpError(res.status);

      const data = body as SyncResponse;
      const restored = await applyResponse(data, batch);
      // Edits this account left here before another one used the device: sent
      // now, with a full pull (what was deleted elsewhere meanwhile goes).
      full = restored > 0;
      rejected = data.rejected?.length ? { count: data.rejected.length, field: data.rejected[0].field } : null;
      // Everything sent, or nothing accepted (retried at the next trigger).
      if (restored > 0) continue;
      if (batch.length === entries.length || data.acked.length === 0) break;
    }
    setStatus({ state: "idle", lastSyncedAt: (await getMeta("lastSyncedAt")) ?? null, errorCode: null, rejected });
    void warmOfflinePages();
    void refreshCatalog();
    void forgetDeletedNeighbours();
  } catch (err) {
    setStatus({
      state: typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "error",
      errorCode: err instanceof HttpError ? err.status : null,
    });
  }
}

let neighboursChecked = false;
/** Once per page load: the edits other accounts left here go if theirs was deleted since. */
async function forgetDeletedNeighbours() {
  if (neighboursChecked) return;
  neighboursChecked = true;
  if ((await localDb.outbox.filter((e) => e.parked != null).count()) > 0) await wipeDeletedAccounts();
}

/**
 * One /api/sync request, abandoned after SYNC_TIMEOUT_MS. "network" when it
 * failed or timed out: the network is then flagged slow (or offline), and an
 * answer that took longer than SLOW_SYNC_MS flags it too; a quick one clears it.
 */
async function post(payload: unknown): Promise<{ res: Response; body: unknown } | "network"> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SYNC_TIMEOUT_MS);
  const started = Date.now();
  try {
    const res = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
      signal: controller.signal,
    });
    const body: unknown = res.headers.get("content-type")?.includes("json") ? await res.json() : null;
    if (Date.now() - started > SLOW_SYNC_MS) markNetworkSlow();
    else markNetworkOk();
    return { res, body };
  } catch {
    markNetworkSlow();
    return "network";
  } finally {
    clearTimeout(timeout);
  }
}

async function needsFullResync() {
  const [cursor, version] = await Promise.all([getMeta("lastSyncedAt"), getMeta("schemaVersion")]);
  return !cursor || version !== localDb.verno;
}

/** How many local edits of the device's account are waiting for the server. */
export async function pendingCount() {
  return (await pushableEntries((await getMeta("userId")) ?? null)).length;
}

/** Entries of the signed-in account (and ones from before accounts were recorded). */
export function pushableEntries(userId: string | null) {
  return localDb.outbox.filter((e) => !e.parked && (e.userId === null || e.userId === userId)).toArray();
}

const KIND_ORDER: Record<string, number> = { workout: 0, workoutExercise: 1, setLog: 2, exerciseNote: 3 };

/**
 * Up to SYNC_MAX_OPS entries; the sets of one workout exercise always travel
 * together (deletions and the renumbering they cause land at once).
 */
export function takeBatch(entries: OutboxEntry[]): OutboxEntry[] {
  const groupOf = (e: OutboxEntry) => (e.kind.startsWith("setLog") ? e.workoutExerciseId ?? e.id : e.key);
  const sorted = [...entries].sort(
    (a, b) => KIND_ORDER[a.kind.split(".")[0]] - KIND_ORDER[b.kind.split(".")[0]] || a.key.localeCompare(b.key)
  );
  const groups = new Map<string, OutboxEntry[]>();
  for (const e of sorted) {
    const g = groups.get(groupOf(e));
    if (g) g.push(e);
    else groups.set(groupOf(e), [e]);
  }
  const batch: OutboxEntry[] = [];
  for (const g of groups.values()) {
    if (batch.length > 0 && batch.length + g.length > SYNC_MAX_OPS) break;
    batch.push(...g.slice(0, SYNC_MAX_OPS));
  }
  return batch;
}

/** Builds the ops of a batch from the rows as they are now. Puts whose row is gone are skipped. */
async function toOps(batch: OutboxEntry[]): Promise<SyncOp[]> {
  const ops: SyncOp[] = [];
  for (const e of batch) {
    const stamp = { id: e.id, clientUpdatedAt: e.clientUpdatedAt };
    switch (e.kind) {
      case "workout.put": {
        const w = await localDb.workouts.get(e.id);
        if (w) ops.push({ kind: e.kind, ...stamp, data: omit(w, "id") });
        break;
      }
      case "workoutExercise.put": {
        const we = await localDb.workoutExercises.get(e.id);
        if (we) ops.push({ kind: e.kind, ...stamp, data: omit(we, "id") });
        break;
      }
      case "setLog.put": {
        const s = await localDb.setLogs.get(e.id);
        if (s) ops.push({ kind: e.kind, ...stamp, data: setLogData(s) });
        break;
      }
      case "setLog.delete":
        ops.push({ kind: e.kind, ...stamp, workoutExerciseId: e.workoutExerciseId ?? "" });
        break;
      case "exerciseNote.put": {
        const n = await localDb.exerciseNotes.get(e.id);
        ops.push({ kind: e.kind, ...stamp, data: { text: n?.text ?? "" } });
        break;
      }
      case "workout.delete":
      case "workoutExercise.delete":
        ops.push({ kind: e.kind, ...stamp });
    }
  }
  return ops;
}

function setLogData(s: LocalSetLog) {
  return {
    workoutExerciseId: s.workoutExerciseId,
    setNumber: s.setNumber,
    setType: s.setType,
    dropIndex: s.dropIndex,
    unilateral: s.unilateral,
    reps: s.reps,
    weight: s.weight,
    repsRight: s.repsRight,
    weightRight: s.weightRight,
    rpe: s.rpe,
    note: s.note,
    durationSec: s.durationSec ?? null,
    distanceKm: s.distanceKm ?? null,
    createdAt: s.createdAt,
  };
}

/**
 * Acknowledges the batch, then merges the pull. An entry edited again while
 * the request was in flight stays queued, and a row with a queued edit keeps
 * its local values over the server's.
 *
 * @returns How many edits of this account, set aside, are queued again.
 */
export async function applyResponse(data: SyncResponse, batch: OutboxEntry[]): Promise<number> {
  const now = new Date().toISOString();
  return localDb.transaction("rw", [...syncedTables(), localDb.outbox, localDb.meta], async () => {
    // 1. Acks.
    const sent = new Map(batch.map((e) => [e.key, e.clientUpdatedAt]));
    for (const key of data.acked) {
      const entry = await localDb.outbox.get(key);
      if (!entry || entry.clientUpdatedAt !== sent.get(key)) continue;
      await localDb.outbox.delete(key);
    }
    // Entries without an account (queued before v5) now belong to this one.
    await localDb.outbox.filter((e) => e.userId === null).modify({ userId: data.userId });

    const pending = new Set(await localDb.outbox.toCollection().primaryKeys());
    const free = (key: string) => !pending.has(key);

    // 2. Full resync: whatever isn't pending is replaced by the server's copy.
    if (data.full) {
      await localDb.workouts.filter((r) => free(`workout:${r.id}`)).delete();
      await localDb.workoutExercises.filter((r) => free(`workoutExercise:${r.id}`)).delete();
      await localDb.setLogs.filter((r) => free(`setLog:${r.clientId}`)).delete();
      await localDb.exercises.clear();
      await localDb.exerciseNotes.filter((r) => free(`exerciseNote:${r.exerciseId}`)).delete();
    }

    // 3. Deletions made elsewhere win over anything pending here.
    for (const t of data.tombstones) {
      if (t.entity === "workout") await removeWorkoutLocally(t.entityId);
      else if (t.entity === "workoutExercise") await removeWorkoutExerciseLocally(t.entityId);
      else {
        await localDb.setLogs.delete(t.entityId);
        await localDb.outbox.delete(`setLog:${t.entityId}`);
      }
    }

    // 4. Server rows.
    await localDb.workouts.bulkPut(
      data.workouts.filter((w) => free(opKey({ kind: "workout.put", id: w.id }))).map((w) => omit(w, "updatedAt"))
    );
    await localDb.workoutExercises.bulkPut(
      data.workoutExercises
        .filter((we) => free(`workoutExercise:${we.id}`))
        .map((we) => omit(we, "updatedAt"))
    );
    const workoutOf = new Map(
      (await localDb.workoutExercises.toArray()).map((we) => [we.id, we.workoutId] as const)
    );
    await localDb.setLogs.bulkPut(
      data.setLogs
        .filter((s) => free(`setLog:${s.clientId}`) && workoutOf.has(s.workoutExerciseId))
        .map((s) => ({ ...omit(s, "updatedAt"), workoutId: workoutOf.get(s.workoutExerciseId)!, syncedAt: now }))
    );
    // Acknowledged sets that came back unchanged are synced too.
    for (const key of data.acked) {
      if (!key.startsWith("setLog:") || pending.has(key)) continue;
      await localDb.setLogs.where("clientId").equals(key.slice(7)).modify({ syncedAt: now });
    }
    await localDb.exercises.bulkPut(data.exercises);
    await localDb.exerciseNotes.bulkPut(data.exerciseNotes.filter((n) => free(`exerciseNote:${n.exerciseId}`)));

    await localDb.meta.bulkPut([
      { key: "userId", value: data.userId },
      { key: "lastSyncedAt", value: data.cursor },
      { key: "schemaVersion", value: localDb.verno },
      { key: "prefs", value: data.prefs },
    ]);
    return unparkEntries(data.userId);
  });
}

/**
 * The session is another account's: this device's copy goes, the previous
 * account's outbox stays (tagged with its owner, pushed when it signs in
 * again), and the next request is a full resync.
 */
async function switchAccount(userId: string) {
  await clearLocalData(userId);
}

/**
 * Forgets the account's synced data and cursor. Its edits not sent yet are
 * set aside with their data: they are never sent under another account, and
 * leave once theirs signs in here again.
 *
 * @param nextUserId - The account taking over, when known.
 */
export async function clearLocalData(nextUserId?: string) {
  // The catalogue holds the account's own exercises: it goes too.
  const tables = [...syncedTables(), localDb.catalog, localDb.meta];
  await localDb.transaction("rw", [...tables, localDb.outbox], async () => {
    await parkEntries();
    await Promise.all(tables.map((t) => t.clear()));
    if (nextUserId) await localDb.meta.put({ key: "userId", value: nextUserId });
  });
}

/** The table holding the row of a queued put; null for a deletion, which needs none. */
function tableOf(kind: OutboxEntry["kind"]): Table<unknown, string> | null {
  switch (kind) {
    case "workout.put":
      return localDb.workouts as Table;
    case "workoutExercise.put":
      return localDb.workoutExercises as Table;
    case "setLog.put":
      return localDb.setLogs as Table;
    case "exerciseNote.put":
      return localDb.exerciseNotes as Table;
    case "workout.delete":
    case "workoutExercise.delete":
    case "setLog.delete":
      return null;
  }
}

async function parkEntries() {
  const current = await getMeta("userId");
  for (const entry of await localDb.outbox.filter((e) => !e.parked).toArray()) {
    // Unknown (never synced): kept, but sent under nobody else's name.
    const userId = entry.userId ?? current ?? "unknown";
    const row = await tableOf(entry.kind)?.get(entry.id);
    await localDb.outbox.delete(entry.key);
    // Two accounts can edit the same catalogue exercise's note: the key holds the account.
    await localDb.outbox.put({ ...entry, userId, key: `${userId}|${entry.key}`, parked: { key: entry.key, row } });
  }
}

/** Queues an account's edits again, their rows back in place. An edit made since then wins. */
async function unparkEntries(userId: string): Promise<number> {
  let restored = 0;
  for (const { parked, ...entry } of await localDb.outbox.filter((e) => e.parked != null && e.userId === userId).toArray()) {
    await localDb.outbox.delete(entry.key);
    if (!parked || (await localDb.outbox.get(parked.key))) continue;
    const table = tableOf(entry.kind);
    // Its data went before edits were set aside with it: nothing left to send.
    if (table && parked.row === undefined) continue;
    if (table) await table.put(parked.row);
    else if (entry.kind === "workout.delete") await removeWorkoutLocally(entry.id);
    else if (entry.kind === "workoutExercise.delete") await removeWorkoutExerciseLocally(entry.id);
    else await localDb.setLogs.delete(entry.id);
    await localDb.outbox.put({ ...entry, key: parked.key });
    restored++;
  }
  return restored;
}

function omit<T extends object, K extends keyof T>(row: T, key: K): Omit<T, K> {
  const copy = { ...row };
  delete copy[key];
  return copy;
}
