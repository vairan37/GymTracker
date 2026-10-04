import Dexie, { type EntityTable } from "dexie";
import type { SetType } from "@/lib/sets";

export type LocalSetLog = {
  clientId: string;
  workoutId: string;
  workoutExerciseId: string;
  setNumber: number;
  setType: SetType;
  /** 0 = main step; 1, 2… = drop steps of the same set. */
  dropIndex: number;
  reps: number | null;
  weight: number | null;
  rpe: number | null;
  note: string | null;
  createdAt: string; // ISO
  syncedAt: string | null; // ISO, null while pending upload
  /** Tombstone: deleted on this device, deletion not yet confirmed by the server. */
  deleted?: boolean;
};

class GymTrackerDB extends Dexie {
  setLogs!: EntityTable<LocalSetLog, "clientId">;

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
