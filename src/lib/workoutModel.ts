import type { SyncedWorkout } from "./sync/protocol";

/**
 * A workout (session or template) as front and back exchange it, dates as ISO
 * strings. It comes from `workoutDataSchema` (src/lib/sync/protocol.ts), the
 * single source of truth for a workout's fields: the shapes below are derived
 * from it instead of being written again, so adding or renaming a field there
 * reaches every one of them.
 */
export type Workout = SyncedWorkout;

/** Fields the server fills in itself: never sent by the client on creation. */
type ServerGeneratedWorkoutField = "id" | "sortOrder" | "sourceId" | "createdAt" | "updatedAt";

/**
 * Body of `POST /api/workouts`: a workout without what the server generates
 * (id, position in the list, copy origin, timestamps).
 */
export type CreateWorkoutInput = Omit<Workout, ServerGeneratedWorkoutField>;

/**
 * Body of `PATCH /api/workouts/[id]`: only the fields the user can edit after
 * creation, each one optional (an absent field is left as it is).
 */
export type UpdateWorkoutInput = Partial<Pick<Workout, "name" | "date">>;

/**
 * What a list row, a menu or a confirmation needs to name a workout, without
 * its dates and order.
 */
export type WorkoutSummary = Pick<Workout, "id" | "name" | "isTemplate">;

/** Response of `POST /api/workouts`: the client only reads the new id and name. */
export type CreateWorkoutResponse = { workout: WorkoutSummary };
