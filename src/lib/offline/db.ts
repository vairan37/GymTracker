import Dexie, { type EntityTable } from "dexie";
import type { SetType } from "@/lib/sets";
import type { StatsDataset } from "@/lib/stats";

export type LocalSetLog = {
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
  createdAt: string; // ISO
  syncedAt: string | null; // ISO, null while pending upload
  /** Tombstone: deleted on this device, deletion not yet confirmed by the server. */
  deleted?: boolean;
};

/**
 * The stats snapshot of the signed-in user (at most one row: storing a
 * user's snapshot drops every other one). Keyed by user so a snapshot is
 * only ever read for the account it was downloaded for.
 */
export type StatsSnapshotRow = {
  userId: string;
  /** StatsDataset version; a row of another version is ignored and replaced. */
  version: number;
  /** ISO time the device downloaded it. */
  fetchedAt: string;
  dataset: StatsDataset;
};

class GymTrackerDB extends Dexie {
  setLogs!: EntityTable<LocalSetLog, "clientId">;
  statsSnapshots!: EntityTable<StatsSnapshotRow, "userId">;

  constructor() {
    super("gymtracker");
    this.version(1).stores({
      // Indexed on workoutExerciseId (per-exercise queries) and syncedAt
      // (cheap "find everything still pending" scans for the sync loop).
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
  }
}

export const localDb = new GymTrackerDB();

/** Live (non-tombstoned) rows of one workout exercise. */
export function liveSetLogs(workoutExerciseId: string) {
  return localDb.setLogs
    .where("workoutExerciseId")
    .equals(workoutExerciseId)
    .filter((l) => !l.deleted)
    .toArray();
}
