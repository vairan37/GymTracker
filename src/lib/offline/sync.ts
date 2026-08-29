import { localDb, type LocalSetLog } from "./db";

/**
 * Seeds IndexedDB from the server snapshot fetched at page load, but never
 * overwrites a local row: if the device already has a pending (or newer)
 * edit for a clientId, that local copy wins until it syncs on its own.
 */
export async function seedFromServer(
  workoutId: string,
  serverLogs: Array<{
    clientId: string;
    workoutExerciseId: string;
    setNumber: number;
    reps: number | null;
    weight: number | null;
    rpe: number | null;
    note: string | null;
    createdAt: string;
  }>
) {
  await localDb.transaction("rw", localDb.setLogs, async () => {
    for (const log of serverLogs) {
      const existing = await localDb.setLogs.get(log.clientId);
      if (existing) continue;
      await localDb.setLogs.put({
        ...log,
        workoutId,
        syncedAt: log.createdAt,
      });
    }
  });
}

let flushing = false;

/** Pushes every unsynced row to the server. Safe to call repeatedly/concurrently. */
export async function flushQueue(): Promise<{ synced: number; failed: boolean }> {
  if (flushing) return { synced: 0, failed: false };
  flushing = true;
  try {
    const pendingAll = await localDb.setLogs
      .filter((l) => l.syncedAt === null)
      .toArray();

    if (pendingAll.length === 0) return { synced: 0, failed: false };
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return { synced: 0, failed: true };
    }

    const res = await fetch("/api/set-logs/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        setLogs: pendingAll.map((l) => ({
          clientId: l.clientId,
          workoutExerciseId: l.workoutExerciseId,
          setNumber: l.setNumber,
          reps: l.reps,
          weight: l.weight,
          rpe: l.rpe,
          note: l.note,
          createdAt: l.createdAt,
        })),
      }),
    });

    if (!res.ok) return { synced: 0, failed: true };

    const { syncedClientIds } = (await res.json()) as {
      syncedClientIds: string[];
    };
    const now = new Date().toISOString();
    await localDb.transaction("rw", localDb.setLogs, async () => {
      for (const clientId of syncedClientIds) {
        await localDb.setLogs.update(clientId, { syncedAt: now });
      }
    });
    return { synced: syncedClientIds.length, failed: false };
  } catch {
    return { synced: 0, failed: true };
  } finally {
    flushing = false;
  }
}

export async function logSet(
  entry: Omit<LocalSetLog, "clientId" | "createdAt" | "syncedAt">
): Promise<LocalSetLog> {
  const record: LocalSetLog = {
    ...entry,
    clientId: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    syncedAt: null,
  };
  await localDb.setLogs.put(record);
  void flushQueue();
  return record;
}

export async function updateSet(
  clientId: string,
  patch: Partial<Pick<LocalSetLog, "reps" | "weight" | "rpe" | "note">>
) {
  await localDb.setLogs.update(clientId, { ...patch, syncedAt: null });
  void flushQueue();
}

export async function deleteSet(clientId: string) {
  await localDb.setLogs.delete(clientId);
  await fetch(`/api/set-logs/${clientId}`, { method: "DELETE" }).catch(() => {});
}
