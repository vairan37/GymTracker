import { afterEach, describe, expect, it } from "vitest";
import { applyMigration, createTestDb } from "./sqlite";

const DROP_SETS_MIGRATION = "20261002120000_add_drop_sets";

describe("add_drop_sets migration", () => {
  let cleanup: (() => Promise<void>) | undefined;
  afterEach(() => cleanup?.());

  it("keeps existing sets valid: normal type, main step, numbers untouched", async () => {
    const db = await createTestDb({ upTo: DROP_SETS_MIGRATION });
    cleanup = db.cleanup;
    await db.client.executeMultiple(`
      INSERT INTO "User" (id, email, passwordHash) VALUES ('u', 'u@t', 'x');
      INSERT INTO "Exercise" VALUES ('e', 'n', 'c', 'b', 'barbell', 't', 'm', '[]', '', '[]', '', '', '');
      INSERT INTO "Workout" (id, userId, name) VALUES ('w', 'u', 'Push');
      INSERT INTO "WorkoutExercise" (id, workoutId, exerciseId, "order", plannedSets) VALUES ('we', 'w', 'e', 0, 3);
      INSERT INTO "SetLog" (id, workoutExerciseId, setNumber, reps, weight, clientId) VALUES
        ('a', 'we', 1, 8, 60, 'ca'), ('b', 'we', 3, 6, 70, 'cb');
    `);
    await applyMigration(db.client, DROP_SETS_MIGRATION);

    const rows = await db.client.execute(
      `SELECT id, setNumber, setType, dropIndex FROM "SetLog" ORDER BY id`
    );
    expect(rows.rows.map((r) => ({ ...r }))).toEqual([
      { id: "a", setNumber: 1, setType: "normal", dropIndex: 0 },
      { id: "b", setNumber: 3, setType: "normal", dropIndex: 0 },
    ]);
    const we = await db.client.execute(`SELECT plannedSetType, dropScope FROM "WorkoutExercise"`);
    expect({ ...we.rows[0] }).toEqual({ plannedSetType: "normal", dropScope: "last" });
  });

  it("renumbers legacy duplicate set numbers in order instead of failing", async () => {
    const db = await createTestDb({ upTo: DROP_SETS_MIGRATION });
    cleanup = db.cleanup;
    await db.client.executeMultiple(`
      INSERT INTO "User" (id, email, passwordHash) VALUES ('u', 'u@t', 'x');
      INSERT INTO "Exercise" VALUES ('e', 'n', 'c', 'b', 'barbell', 't', 'm', '[]', '', '[]', '', '', '');
      INSERT INTO "Workout" (id, userId, name) VALUES ('w', 'u', 'Push');
      INSERT INTO "WorkoutExercise" (id, workoutId, exerciseId, "order", plannedSets) VALUES ('we', 'w', 'e', 0, 3);
      INSERT INTO "SetLog" (id, workoutExerciseId, setNumber, clientId, createdAt) VALUES
        ('a', 'we', 1, 'ca', '2026-01-01 10:00:00'),
        ('c', 'we', 2, 'cc', '2026-01-01 10:10:00'),
        ('b', 'we', 2, 'cb', '2026-01-01 10:05:00');
    `);
    await applyMigration(db.client, DROP_SETS_MIGRATION);

    const rows = await db.client.execute(`SELECT id, setNumber FROM "SetLog" ORDER BY setNumber`);
    expect(rows.rows.map((r) => [r.id, r.setNumber])).toEqual([
      ["a", 1],
      ["b", 2],
      ["c", 3],
    ]);
  });
});
