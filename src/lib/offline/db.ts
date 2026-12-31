import Dexie, { type EntityTable } from "dexie";
import type { SetType } from "@/lib/sets";
import type {
  CatalogExercise,
  SyncOpKind,
  SyncedExercise,
  SyncedExerciseNote,
  SyncedPrefs,
  SyncedWorkout,
  SyncedWorkoutExercise,
} from "@/lib/sync/protocol";

/**
 * The device's copy of the signed-in user's data. The pages read it (never
 * Turso); every local write also goes to the outbox, which the sync engine
 * (src/lib/offline/sync.ts) pushes to /api/sync before pulling what changed.
 */

export type LocalWorkout = Omit<SyncedWorkout, "updatedAt">;
export type LocalWorkoutExercise = Omit<SyncedWorkoutExercise, "updatedAt">;
export type LocalExercise = SyncedExercise;
export type LocalExerciseNote = SyncedExerciseNote;

export interface LocalSetLog {
  clientId: string;
  workoutId: string;
  workoutExerciseId: string;
  setNumber: number;
  setType: SetType;
  /** 0 = main step; 1, 2… = drop steps of the same set. */
  dropIndex: number;
  /** reps/weight are the left side, repsRight/weightRight the right one. */
  unilateral: boolean;
  reps: number | null;
  weight: number | null;
  repsRight: number | null;
  weightRight: number | null;
  rpe: number | null;
  note: string | null;
  /** Duration sets only (see src/lib/trackMode.ts); absent on rows from before. */
  durationSec?: number | null;
  distanceKm?: number | null;
  createdAt: string; // ISO
  /** ISO, null while the row has an edit waiting in the outbox. */
  syncedAt: string | null;
  /** Rows from before Dexie v5 only (deletions now remove the row). */
  deleted?: boolean;
}

/**
 * One row written here and not yet acknowledged by the server. Keyed by
 * "entity:id" (opKey): a second edit of the same row replaces the entry, and
 * a deletion replaces a pending put. A put's data is read from its table
 * when the outbox is pushed, so it always carries the latest values.
 */
export interface OutboxEntry {
  key: string;
  kind: SyncOpKind;
  id: string;
  /** Device time of the edit: "last write wins" on the server. */
  clientUpdatedAt: string;
  /** Set ops: the set's workout exercise (its sets travel in one request). */
  workoutExerciseId?: string;
  /** The account the edit was made under; null for rows queued before v5. */
  userId: string | null;
  /**
   * Set aside while another account uses the device: the row the edit was
   * made on (its table is emptied), under a key of its own.
   */
  parked?: { key: string; row: unknown };
}

/** Small key/value table: sync cursor, account, preferences. */
type MetaValues = {
  /** The account the local data belongs to. */
  userId: string;
  /** Pull cursor: server time handed back by the last sync. */
  lastSyncedAt: string;
  /** Dexie version the data was synced under: another one forces a full resync. */
  schemaVersion: number;
  prefs: SyncedPrefs;
  /** When the offline picker's catalogue was last fetched (ms since epoch). */
  catalogFetchedAt: number;
};
export type MetaRow = { [K in keyof MetaValues]: { key: K; value: MetaValues[K] } }[keyof MetaValues];


class GymTrackerDB extends Dexie {
  setLogs!: EntityTable<LocalSetLog, "clientId">;
  workouts!: EntityTable<LocalWorkout, "id">;
  workoutExercises!: EntityTable<LocalWorkoutExercise, "id">;
  exercises!: EntityTable<LocalExercise, "id">;
  exerciseNotes!: EntityTable<LocalExerciseNote, "exerciseId">;
  /** Every exercise the user can pick, for the picker offline (src/lib/offline/catalog.ts). */
  catalog!: EntityTable<CatalogExercise, "id">;
  outbox!: EntityTable<OutboxEntry, "key">;
  meta!: EntityTable<MetaRow, "key">;

  constructor() {
    super("gymtracker");
    this.version(1).stores({
      setLogs: "clientId, workoutId, workoutExerciseId, syncedAt",
    });
    // Rows from before drop sets are normal, single-step sets.
    this.version(2)
      .stores({ setLogs: "clientId, workoutId, workoutExerciseId, syncedAt" })
      .upgrade((tx) =>
        tx
          .table("setLogs")
          .toCollection()
          .modify((row: Partial<LocalSetLog>) => {
            row.setType ??= "normal";
            row.dropIndex ??= 0;
          })
      );
    // Rows from before unilateral sets are bilateral.
    this.version(3)
      .stores({ setLogs: "clientId, workoutId, workoutExerciseId, syncedAt" })
      .upgrade((tx) =>
        tx
          .table("setLogs")
          .toCollection()
          .modify((row: Partial<LocalSetLog>) => {
            row.unilateral ??= false;
            row.repsRight ??= null;
            row.weightRight ??= null;
          })
      );
    this.version(4).stores({
      setLogs: "clientId, workoutId, workoutExerciseId, syncedAt",
      statsSnapshots: "userId",
    });
    // Local-first: the user's workouts live here too, and pending edits move
    // from setLogs.syncedAt/deleted to the outbox. No cursor yet, so the
    // first sync is a full one.
    this.version(5)
      .stores({
        setLogs: "clientId, workoutId, workoutExerciseId, createdAt",
        // The stats are computed from the synced tables now.
        statsSnapshots: null,
        workouts: "id, isTemplate, date",
        workoutExercises: "id, workoutId, exerciseId",
        exercises: "id",
        outbox: "key, userId",
        meta: "key",
      })
      .upgrade(async (tx) => {
        const now = new Date().toISOString();
        const pending = await tx
          .table<LocalSetLog>("setLogs")
          .filter((l) => l.syncedAt === null || l.deleted === true)
          .toArray();
        await tx.table<OutboxEntry>("outbox").bulkPut(
          pending.map((l) => ({
            key: `setLog:${l.clientId}`,
            kind: l.deleted ? "setLog.delete" : "setLog.put",
            id: l.clientId,
            clientUpdatedAt: now,
            workoutExerciseId: l.workoutExerciseId,
            userId: null,
          }))
        );
        await tx
          .table<LocalSetLog>("setLogs")
          .filter((l) => l.deleted === true)
          .delete();
      });
    // The user's notes on exercises. A new version forces a full resync,
    // which fills the table.
    this.version(6).stores({ exerciseNotes: "exerciseId" });
    // The offline picker's catalogue, filled after a sync (not a synced table).
    this.version(7).stores({ catalog: "id" });
  }
}

export const localDb = new GymTrackerDB();

/** The tables the sync engine replaces on a full resync (never the outbox). */
export const syncedTables = () => [
  localDb.workouts,
  localDb.workoutExercises,
  localDb.setLogs,
  localDb.exercises,
  localDb.exerciseNotes,
];

/** Rows of one workout exercise. */
export function liveSetLogs(workoutExerciseId: string) {
  return localDb.setLogs.where("workoutExerciseId").equals(workoutExerciseId).toArray();
}

export async function getMeta<K extends keyof MetaValues>(key: K): Promise<MetaValues[K] | undefined> {
  const row = await localDb.meta.get(key);
  return row?.value as MetaValues[K] | undefined;
}

/**
 * Removes a workout and everything under it from the device, outbox entries
 * included (the server deletes the children with it). Call inside a
 * transaction over the synced tables and the outbox.
 */
export async function removeWorkoutLocally(workoutId: string) {
  const weIds = await localDb.workoutExercises.where("workoutId").equals(workoutId).primaryKeys();
  for (const weId of weIds) await removeWorkoutExerciseLocally(weId);
  await localDb.workouts.delete(workoutId);
  await localDb.outbox.delete(`workout:${workoutId}`);
}

/** Same for one workout exercise and its sets. */
export async function removeWorkoutExerciseLocally(workoutExerciseId: string) {
  const setIds = await localDb.setLogs.where("workoutExerciseId").equals(workoutExerciseId).primaryKeys();
  await localDb.setLogs.bulkDelete(setIds);
  await localDb.outbox.bulkDelete(setIds.map((id) => `setLog:${id}`));
  await localDb.workoutExercises.delete(workoutExerciseId);
  await localDb.outbox.delete(`workoutExercise:${workoutExerciseId}`);
}
