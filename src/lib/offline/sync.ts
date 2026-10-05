import { localDb, liveSetLogs, type LocalSetLog } from "./db";
import {
  planAddStep,
  planNewSet,
  planRemoveSet,
  planRemoveStep,
  type EditPlan,
  type SetType,
  type StepValues,
} from "@/lib/sets";

type ServerSetLog = Omit<LocalSetLog, "workoutId" | "syncedAt" | "deleted">;

/**
 * Seeds IndexedDB from the server snapshot fetched at page load. A local row
 * with a pending edit or deletion wins until it syncs on its own; rows
 * already in sync take the server's version (which may have been
 * renumbered), and synced rows the server no longer has are dropped.
 */
export async function seedFromServer(workoutId: string, serverLogs: ServerSetLog[]) {
  await localDb.transaction("rw", localDb.setLogs, async () => {
    const serverIds = new Set(serverLogs.map((l) => l.clientId));
    for (const log of serverLogs) {
      const existing = await localDb.setLogs.get(log.clientId);
      if (existing && existing.syncedAt === null) continue;
      await localDb.setLogs.put({ ...log, workoutId, syncedAt: existing?.syncedAt ?? log.createdAt });
    }
    await localDb.setLogs
      .where("workoutId")
      .equals(workoutId)
      .filter((l) => l.syncedAt !== null && !serverIds.has(l.clientId))
      .delete();
  });
}

// Requests stay well under the server's row limit. A workout exercise's
// pending rows always travel in the same request, so the steps of a set and
// a renumbering are applied together.
const MAX_ROWS_PER_REQUEST = 200;

function chunkByExercise(rows: LocalSetLog[]): LocalSetLog[][] {
  const byExercise = new Map<string, LocalSetLog[]>();
  for (const r of rows) {
    const list = byExercise.get(r.workoutExerciseId);
    if (list) list.push(r);
    else byExercise.set(r.workoutExerciseId, [r]);
  }
  const chunks: LocalSetLog[][] = [];
  let current: LocalSetLog[] = [];
  for (const group of byExercise.values()) {
    if (current.length > 0 && current.length + group.length > MAX_ROWS_PER_REQUEST) {
      chunks.push(current);
      current = [];
    }
    current.push(...group);
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

/** The fields that travel to the server; a row edited mid-flight compares unequal. */
function wireFields(l: LocalSetLog) {
  return JSON.stringify([
    l.setNumber,
    l.setType,
    l.dropIndex,
    l.unilateral,
    l.reps,
    l.weight,
    l.repsRight,
    l.weightRight,
    l.rpe,
    l.note,
    !!l.deleted,
  ]);
}

let flushing = false;

/** Pushes every unsynced row and deletion to the server. Safe to call repeatedly/concurrently. */
export async function flushQueue(): Promise<{ synced: number; failed: boolean }> {
  if (flushing) return { synced: 0, failed: false };
  flushing = true;
  try {
    const pendingAll = await localDb.setLogs.filter((l) => l.syncedAt === null).toArray();

    if (pendingAll.length === 0) return { synced: 0, failed: false };
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return { synced: 0, failed: true };
    }

    let synced = 0;
    let failed = false;
    for (const chunk of chunkByExercise(pendingAll)) {
      const res = await fetch("/api/set-logs/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          setLogs: chunk
            .filter((l) => !l.deleted)
            .map((l) => ({
              clientId: l.clientId,
              workoutExerciseId: l.workoutExerciseId,
              setNumber: l.setNumber,
              setType: l.setType,
              dropIndex: l.dropIndex,
              unilateral: l.unilateral,
              reps: l.reps,
              weight: l.weight,
              repsRight: l.repsRight,
              weightRight: l.weightRight,
              rpe: l.rpe,
              note: l.note,
              createdAt: l.createdAt,
            })),
          deleted: chunk
            .filter((l) => l.deleted)
            .map((l) => ({ clientId: l.clientId, workoutExerciseId: l.workoutExerciseId })),
        }),
      });
      if (!res.ok) {
        failed = true;
        continue;
      }

      const { syncedClientIds } = (await res.json()) as { syncedClientIds: string[] };
      const sent = new Map(chunk.map((l) => [l.clientId, wireFields(l)]));
      const now = new Date().toISOString();
      await localDb.transaction("rw", localDb.setLogs, async () => {
        for (const clientId of syncedClientIds) {
          const row = await localDb.setLogs.get(clientId);
          // Edited again while the request was in flight: keep it pending.
          if (!row || wireFields(row) !== sent.get(clientId)) continue;
          if (row.deleted) await localDb.setLogs.delete(clientId);
          else await localDb.setLogs.update(clientId, { syncedAt: now });
        }
      });
      synced += syncedClientIds.length;
    }
    return { synced, failed };
  } catch {
    return { synced: 0, failed: true };
  } finally {
    flushing = false;
  }
}

/**
 * Applies an edit plan to one workout exercise in a single local
 * transaction, then queues it. Deletions become tombstones so they reach
 * the server in the same batch as the renumbering they cause.
 */
async function applyPlan(
  workoutId: string,
  workoutExerciseId: string,
  buildPlan: (rows: LocalSetLog[]) => EditPlan
) {
  await localDb.transaction("rw", localDb.setLogs, async () => {
    const plan = buildPlan(await liveSetLogs(workoutExerciseId));
    for (const clientId of plan.remove) {
      await localDb.setLogs.update(clientId, { deleted: true, syncedAt: null });
    }
    for (const { clientId, patch } of plan.update) {
      await localDb.setLogs.update(clientId, { ...patch, syncedAt: null });
    }
    const createdAt = new Date().toISOString();
    for (const row of plan.create) {
      await localDb.setLogs.put({
        ...row,
        clientId: crypto.randomUUID(),
        workoutId,
        workoutExerciseId,
        note: null,
        createdAt,
        syncedAt: null,
      });
    }
  });
  void flushQueue();
}

/** Logs a whole set — every step of a drop set, on both sides if unilateral, at once. */
export function logSetGroup(entry: {
  workoutId: string;
  workoutExerciseId: string;
  setType: SetType;
  unilateral: boolean;
  steps: StepValues[];
}) {
  return applyPlan(entry.workoutId, entry.workoutExerciseId, (rows) =>
    planNewSet(rows, entry.setType, entry.steps, entry.unilateral)
  );
}

export function addStep(workoutId: string, workoutExerciseId: string, setNumber: number, values: StepValues) {
  return applyPlan(workoutId, workoutExerciseId, (rows) => planAddStep(rows, setNumber, values));
}

export function removeStep(workoutId: string, workoutExerciseId: string, clientId: string) {
  return applyPlan(workoutId, workoutExerciseId, (rows) => planRemoveStep(rows, clientId));
}

export function removeSet(workoutId: string, workoutExerciseId: string, setNumber: number) {
  return applyPlan(workoutId, workoutExerciseId, (rows) => planRemoveSet(rows, setNumber));
}

export async function updateSet(
  clientId: string,
  patch: Partial<Pick<LocalSetLog, "reps" | "weight" | "repsRight" | "weightRight" | "rpe" | "note">>
) {
  await localDb.setLogs.update(clientId, { ...patch, syncedAt: null });
  void flushQueue();
}
