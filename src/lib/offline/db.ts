import Dexie, { type EntityTable } from "dexie";

export type LocalSetLog = {
  clientId: string;
  workoutId: string;
  workoutExerciseId: string;
  setNumber: number;
  reps: number | null;
  weight: number | null;
  rpe: number | null;
  note: string | null;
  createdAt: string; // ISO
  syncedAt: string | null; // ISO, null while pending upload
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
  }
}

export const localDb = new GymTrackerDB();
