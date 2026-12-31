import { z } from "zod";
import { DROP_SCOPES, DROP_UNITS, MAX_DROP_STEPS, MIN_DROP_STEPS, setTypeSchema } from "@/lib/sets";
import { MAX_DISTANCE_KM, MAX_DURATION_SEC, TRACK_MODES } from "@/lib/trackMode";

/**
 * POST /api/sync: the device pushes its outbox (rows written locally) and
 * pulls what changed on the server since its cursor. Shared by the route
 * (src/lib/server/sync.ts) and the device (src/lib/offline/sync.ts).
 *
 * Every row id is minted where the row is created (UUID on the device), so
 * replaying an op is harmless. Conflicts: the edit with the newest
 * clientUpdatedAt wins; a deletion always wins.
 */

export const SYNC_MAX_OPS = 500;

const iso = z.string().datetime({ offset: true });
const id = z.string().min(1).max(64);

export const workoutDataSchema = z.object({
  name: z.string().min(1).max(100),
  date: iso.nullable(),
  isTemplate: z.boolean(),
  sortOrder: z.number().int(),
  sourceId: id.nullable(),
  createdAt: iso,
});

export const workoutExerciseDataSchema = z.object({
  workoutId: id,
  exerciseId: id,
  order: z.number().int().min(0),
  plannedSets: z.number().int().min(0).max(50),
  plannedSetType: setTypeSchema,
  dropSteps: z.number().int().min(MIN_DROP_STEPS).max(MAX_DROP_STEPS),
  dropAmount: z.number().min(0).max(999),
  dropUnit: z.enum(DROP_UNITS),
  dropScope: z.enum(DROP_SCOPES),
  // Optional: an app still cached from before duration exercises sends
  // none, and must not reset them (the server keeps the stored values).
  trackMode: z.enum(TRACK_MODES).optional(),
  plannedDurationSec: z.number().int().min(1).max(MAX_DURATION_SEC).nullable().optional(),
  plannedDistanceKm: z.number().positive().max(MAX_DISTANCE_KM).nullable().optional(),
});

export const setLogDataSchema = z.object({
  workoutExerciseId: id,
  setNumber: z.number().int().min(1),
  setType: setTypeSchema,
  dropIndex: z.number().int().min(0),
  unilateral: z.boolean(),
  // Decimals: a rep that was not finished is logged as a half (8.5).
  reps: z.number().min(0).nullable(),
  weight: z.number().min(0).max(999).nullable(),
  repsRight: z.number().min(0).nullable(),
  weightRight: z.number().min(0).max(999).nullable(),
  rpe: z.number().min(0).max(10).nullable(),
  note: z.string().max(500).nullable(),
  // Duration sets (see src/lib/trackMode.ts); absent from older apps.
  durationSec: z.number().int().min(0).max(MAX_DURATION_SEC).nullable().optional(),
  distanceKm: z.number().min(0).max(MAX_DISTANCE_KM).nullable().optional(),
  createdAt: iso,
});

/** The user's own note on an exercise; "" = no note. Its op id is the exerciseId. */
export const EXERCISE_NOTE_MAX = 1000;
export const exerciseNoteDataSchema = z.object({
  text: z.string().max(EXERCISE_NOTE_MAX),
});

const stamp = { id, clientUpdatedAt: iso };

export const syncOpSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("workout.put"), ...stamp, data: workoutDataSchema }),
  z.object({ kind: z.literal("workoutExercise.put"), ...stamp, data: workoutExerciseDataSchema }),
  z.object({ kind: z.literal("setLog.put"), ...stamp, data: setLogDataSchema }),
  z.object({ kind: z.literal("exerciseNote.put"), ...stamp, data: exerciseNoteDataSchema }),
  z.object({ kind: z.literal("workout.delete"), ...stamp }),
  z.object({ kind: z.literal("workoutExercise.delete"), ...stamp }),
  // The set's workout exercise travels along: its sets are renumbered together.
  z.object({ kind: z.literal("setLog.delete"), ...stamp, workoutExerciseId: id }),
]);

export const syncRequestSchema = z.object({
  /**
   * The account the device's outbox belongs to (null before its first
   * sync). Another account signed in: answered 409 with nothing applied,
   * so an outbox never lands on the wrong account.
   */
  userId: z.string().min(1).nullable().default(null),
  /** The cursor of the last pull; null asks for everything (full resync). */
  since: iso.nullable(),
  ops: z.array(syncOpSchema).max(SYNC_MAX_OPS).default([]),
});

/** An op the server could not read: set aside, it stays in the device's outbox. */
export interface SyncRejection {
  /** Its opKey, null when even that is unreadable. */
  key: string | null;
  /** The first field refused ("reps"), and why (zod's code). */
  field: string;
  code: string;
}

/**
 * Reads a request op by op: one the schema refuses is set aside, so that it
 * never holds the others back. Null when the request itself is unreadable.
 */
export function readSyncRequest(body: unknown): { request: SyncRequest; rejected: SyncRejection[] } | null {
  const envelope = syncRequestSchema.extend({ ops: z.array(z.unknown()).max(SYNC_MAX_OPS).default([]) }).safeParse(body);
  if (!envelope.success) return null;
  const ops: SyncOp[] = [];
  const rejected: SyncRejection[] = [];
  for (const raw of envelope.data.ops) {
    const op = syncOpSchema.safeParse(raw);
    if (op.success) {
      ops.push(op.data);
      continue;
    }
    const named = z.object({ kind: z.string(), id: z.string() }).safeParse(raw);
    const issue = op.error.issues[0];
    rejected.push({
      key: named.success ? opKey(named.data as Pick<SyncOp, "kind" | "id">) : null,
      field: String(issue?.path.at(-1) ?? "?"),
      code: issue?.code ?? "?",
    });
  }
  return { request: { ...envelope.data, ops }, rejected };
}

export type SyncOp = z.infer<typeof syncOpSchema>;
export type SyncOpKind = SyncOp["kind"];
export type SyncRequest = z.infer<typeof syncRequestSchema>;
export type WorkoutData = z.infer<typeof workoutDataSchema>;
export type WorkoutExerciseData = z.infer<typeof workoutExerciseDataSchema>;
export type SetLogData = z.infer<typeof setLogDataSchema>;

/** The key an op is acknowledged under, and the outbox's primary key. */
export function opKey(op: Pick<SyncOp, "kind" | "id">): string {
  return `${op.kind.split(".")[0]}:${op.id}`;
}

/** A row as the server sends it back: the synced data plus its key and last server update. */
interface SyncedRow {
  updatedAt: string | null;
}

export interface SyncedWorkout extends WorkoutData, SyncedRow {
  id: string;
}

export interface SyncedWorkoutExercise extends WorkoutExerciseData, SyncedRow {
  id: string;
}

export interface SyncedSetLog extends SetLogData, SyncedRow {
  clientId: string;
}

export interface SyncedExerciseNote {
  exerciseId: string;
  text: string;
}

/** What the device keeps of an exercise used in the user's workouts. */
export interface SyncedExercise {
  id: string;
  name: string;
  category: string;
  bodyPart: string;
  equipment: string;
  target: string;
  secondaryMuscles: string[];
  image: string;
  gifUrl: string;
}

/** An exercise of the offline picker's catalogue (GET /api/exercises/catalog). */
export interface CatalogExercise extends SyncedExercise {
  /** The user's own exercise, not the shared catalogue. */
  isCustom: boolean;
}

/** 409 body: the device's data belongs to another account than the session's. */
export interface SyncAccountMismatch {
  error: "account-mismatch";
  userId: string;
}

export interface SyncedPrefs {
  email: string;
  units: string;
  weeklyGoal: number;
  bodyWeightKg: number | null;
  weightStepKg: number;
  restSeconds: number;
}

export interface SyncResponse {
  userId: string;
  /** opKey of every op the device can drop from its outbox. */
  acked: string[];
  /** Ops refused, kept in the outbox. Absent from an older server. */
  rejected?: SyncRejection[];
  /** Pass back as `since` next time. Server time, never the device's clock. */
  cursor: string;
  /** True when `since` was null: the device replaces its copy. */
  full: boolean;
  workouts: SyncedWorkout[];
  workoutExercises: SyncedWorkoutExercise[];
  setLogs: SyncedSetLog[];
  exercises: SyncedExercise[];
  exerciseNotes: SyncedExerciseNote[];
  tombstones: { entity: "workout" | "workoutExercise" | "setLog"; entityId: string }[];
  prefs: SyncedPrefs;
}
