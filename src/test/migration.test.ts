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

  it("renumbers when creation order disagrees with set numbers", async () => {
    const db = await createTestDb({ upTo: DROP_SETS_MIGRATION });
    cleanup = db.cleanup;
    // Set 2 deleted, next set logged as count + 1 = 3 (a duplicate), and so on.
    await db.client.executeMultiple(`
      INSERT INTO "User" (id, email, passwordHash) VALUES ('u', 'u@t', 'x');
      INSERT INTO "Exercise" VALUES ('e', 'n', 'c', 'b', 'barbell', 't', 'm', '[]', '', '[]', '', '', '');
      INSERT INTO "Workout" (id, userId, name) VALUES ('w', 'u', 'Push');
      INSERT INTO "WorkoutExercise" (id, workoutId, exerciseId, "order", plannedSets) VALUES ('we', 'w', 'e', 0, 3);
      INSERT INTO "SetLog" (id, workoutExerciseId, setNumber, clientId, createdAt) VALUES
        ('r1', 'we', 1, 'c1', '2026-01-01 10:00:00'),
        ('r3', 'we', 3, 'c3', '2026-01-01 10:10:00'),
        ('r4', 'we', 3, 'c4', '2026-01-01 10:15:00'),
        ('r5', 'we', 4, 'c5', '2026-01-01 10:20:00'),
        ('r6', 'we', 4, 'c6', '2026-01-01 10:25:00');
    `);
    await applyMigration(db.client, DROP_SETS_MIGRATION);

    const rows = await db.client.execute(`SELECT id, setNumber FROM "SetLog" ORDER BY setNumber`);
    expect(rows.rows.map((r) => [r.id, r.setNumber])).toEqual([
      ["r1", 1],
      ["r3", 2],
      ["r4", 3],
      ["r5", 4],
      ["r6", 5],
    ]);
    const scratch = await db.client.execute(`SELECT name FROM sqlite_master WHERE name = '_SetLogRenumber'`);
    expect(scratch.rows).toHaveLength(0);
  });
});

describe("add_unilateral_sets migration", () => {
  let cleanup: (() => Promise<void>) | undefined;
  afterEach(() => cleanup?.());

  it("keeps existing sets bilateral with no right side", async () => {
    const db = await createTestDb({ upTo: "20261005120000_add_unilateral_sets" });
    cleanup = db.cleanup;
    await db.client.executeMultiple(`
      INSERT INTO "User" (id, email, passwordHash) VALUES ('u', 'u@t', 'x');
      INSERT INTO "Exercise" VALUES ('e', 'n', 'c', 'b', 'barbell', 't', 'm', '[]', '', '[]', '', '', '');
      INSERT INTO "Workout" (id, userId, name) VALUES ('w', 'u', 'Push');
      INSERT INTO "WorkoutExercise" (id, workoutId, exerciseId, "order", plannedSets) VALUES ('we', 'w', 'e', 0, 3);
      INSERT INTO "SetLog" (id, workoutExerciseId, setNumber, setType, dropIndex, reps, weight, clientId) VALUES
        ('a', 'we', 1, 'normal', 0, 8, 60, 'ca'), ('b', 'we', 2, 'drop', 0, 8, 60, 'cb'), ('c', 'we', 2, 'drop', 1, 8, 48, 'cc');
    `);
    await applyMigration(db.client, "20261005120000_add_unilateral_sets");

    const rows = await db.client.execute(
      `SELECT id, unilateral, reps, weight, repsRight, weightRight FROM "SetLog" ORDER BY id`
    );
    expect(rows.rows.map((r) => ({ ...r }))).toEqual([
      { id: "a", unilateral: 0, reps: 8, weight: 60, repsRight: null, weightRight: null },
      { id: "b", unilateral: 0, reps: 8, weight: 60, repsRight: null, weightRight: null },
      { id: "c", unilateral: 0, reps: 8, weight: 48, repsRight: null, weightRight: null },
    ]);
  });
});

describe("add_last_set_lookup migration", () => {
  let cleanup: (() => Promise<void>) | undefined;
  afterEach(() => cleanup?.());

  it("backfills the owner and the newest set date, sets untouched", async () => {
    const db = await createTestDb({ upTo: "20261006120000_add_last_set_lookup" });
    cleanup = db.cleanup;
    await db.client.executeMultiple(`
      INSERT INTO "User" (id, email, passwordHash) VALUES ('u', 'u@t', 'x');
      INSERT INTO "Exercise" VALUES ('e', 'n', 'c', 'b', 'barbell', 't', 'm', '[]', '', '[]', '', '', '');
      INSERT INTO "Workout" (id, userId, name) VALUES ('w', 'u', 'Push');
      INSERT INTO "WorkoutExercise" (id, workoutId, exerciseId, "order", plannedSets) VALUES ('done', 'w', 'e', 0, 3), ('empty', 'w', 'e', 1, 3);
      INSERT INTO "SetLog" (id, workoutExerciseId, setNumber, clientId, createdAt, reps, weight) VALUES
        ('a', 'done', 1, 'ca', '2026-09-01T10:00:00.000+00:00', 8, 60),
        ('b', 'done', 2, 'cb', '2026-09-01T10:05:00.000+00:00', 8, 62.5);
    `);
    const before = await db.client.execute(`SELECT * FROM "SetLog" ORDER BY id`);
    await applyMigration(db.client, "20261006120000_add_last_set_lookup");

    const we = await db.client.execute(`SELECT id, userId, lastSetAt FROM "WorkoutExercise" ORDER BY id`);
    expect(we.rows.map((r) => ({ ...r }))).toEqual([
      { id: "done", userId: "u", lastSetAt: "2026-09-01T10:05:00.000+00:00" },
      { id: "empty", userId: "u", lastSetAt: null },
    ]);
    const after = await db.client.execute(`SELECT * FROM "SetLog" ORDER BY id`);
    expect(after.rows.map((r) => ({ ...r }))).toEqual(before.rows.map((r) => ({ ...r })));
  });
});


describe("offline_sync migration", () => {
  const OFFLINE_SYNC_MIGRATION = "20261209120000_offline_sync";
  let cleanup: (() => Promise<void>) | undefined;
  afterEach(() => cleanup?.());

  it("stamps existing rows with their creation time as updatedAt", async () => {
    const db = await createTestDb({ upTo: OFFLINE_SYNC_MIGRATION });
    cleanup = db.cleanup;
    await db.client.executeMultiple(`
      INSERT INTO "User" (id, email, passwordHash) VALUES ('u', 'u@t', 'x');
      INSERT INTO "Exercise" (id, name, category, bodyPart, equipment, target, muscleGroup, secondaryMuscles, instructionsFr, instructionStepsFr, image, gifUrl, attribution)
        VALUES ('e', 'n', 'c', 'b', 'barbell', 't', 'm', '[]', '', '[]', '', '', '');
      INSERT INTO "Workout" (id, userId, name, createdAt) VALUES ('w', 'u', 'Push', '2026-03-01T10:00:00.000+00:00');
      INSERT INTO "WorkoutExercise" (id, workoutId, exerciseId, "order", plannedSets) VALUES ('we', 'w', 'e', 0, 3);
      INSERT INTO "SetLog" (id, workoutExerciseId, setNumber, clientId, createdAt)
        VALUES ('s', 'we', 1, 'cs', '2026-03-01T10:05:00.000+00:00');
    `);
    await applyMigration(db.client, OFFLINE_SYNC_MIGRATION);

    const row = async (sql: string) => ({ ...(await db.client.execute(sql)).rows[0] });
    expect(await row(`SELECT updatedAt, clientUpdatedAt FROM "Workout"`)).toEqual({
      updatedAt: "2026-03-01T10:00:00.000+00:00",
      clientUpdatedAt: null,
    });
    expect(await row(`SELECT updatedAt FROM "WorkoutExercise"`)).toEqual({ updatedAt: "2026-03-01T10:00:00.000+00:00" });
    expect(await row(`SELECT updatedAt FROM "SetLog"`)).toEqual({ updatedAt: "2026-03-01T10:05:00.000+00:00" });
    expect(await row(`SELECT COUNT(*) AS n FROM "Tombstone"`)).toEqual({ n: 0 });
  });
});

describe("half_reps migration", () => {
  const HALF_REPS_MIGRATION = "20261231180000_half_reps";
  let cleanup: (() => Promise<void>) | undefined;
  afterEach(() => cleanup?.());

  it("keeps every set and its indexes, and then takes 8.5", async () => {
    const db = await createTestDb({ upTo: HALF_REPS_MIGRATION });
    cleanup = db.cleanup;
    await db.client.executeMultiple(`
      INSERT INTO "User" (id, email, passwordHash) VALUES ('u', 'u@t', 'x');
      INSERT INTO "Exercise" (id, name, category, bodyPart, equipment, target, muscleGroup, secondaryMuscles, instructionsFr, instructionStepsFr, image, gifUrl, attribution)
        VALUES ('e', 'n', 'c', 'b', 'barbell', 't', 'm', '[]', '', '[]', '', '', '');
      INSERT INTO "Workout" (id, userId, name) VALUES ('w', 'u', 'Push');
      INSERT INTO "WorkoutExercise" (id, workoutId, exerciseId, "order", plannedSets) VALUES ('we', 'w', 'e', 0, 3);
      INSERT INTO "SetLog" (id, workoutExerciseId, setNumber, dropIndex, setType, unilateral, reps, weight, repsRight, weightRight, rpe, note, clientId, durationSec, distanceKm, clientUpdatedAt, updatedAt) VALUES
        ('a', 'we', 1, 0, 'drop', 1, 8, 62.5, 7, 60, 8.5, 'ok', 'ca', NULL, NULL, '2026-12-01T10:00:00.000+00:00', '2026-12-01T10:00:01.000+00:00'),
        ('b', 'we', 2, 0, 'normal', 0, NULL, NULL, NULL, NULL, NULL, NULL, 'cb', 1200, 3.2, NULL, NULL);
    `);
    const rows = async () => (await db.client.execute(`SELECT * FROM "SetLog" ORDER BY id`)).rows.map((r) => ({ ...r }));
    const indexes = async () =>
      (await db.client.execute(`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'SetLog' ORDER BY name`)).rows.map((r) => r.name);
    const [before, indexesBefore] = [await rows(), await indexes()];
    await applyMigration(db.client, HALF_REPS_MIGRATION);
    expect(await rows()).toEqual(before);
    expect(await indexes()).toEqual(indexesBefore);

    await db.prisma.setLog.update({ where: { id: "a" }, data: { reps: 8.5 } });
    expect(await db.prisma.setLog.findUnique({ where: { id: "a" } })).toMatchObject({ reps: 8.5, repsRight: 7 });
  });
});

describe("email_verification migration", () => {
  const EMAIL_VERIFICATION_MIGRATION = "20261231200000_email_verification";
  let cleanup: (() => Promise<void>) | undefined;
  afterEach(() => cleanup?.());

  it("leaves existing accounts verified, their workouts in place, and those the old app still creates too", async () => {
    const db = await createTestDb({ upTo: EMAIL_VERIFICATION_MIGRATION });
    cleanup = db.cleanup;
    await db.client.executeMultiple(`
      INSERT INTO "User" (id, email, passwordHash) VALUES ('old', 'old@t', 'x');
      INSERT INTO "Workout" (id, userId, name) VALUES ('w', 'old', 'Push');
    `);
    await applyMigration(db.client, EMAIL_VERIFICATION_MIGRATION);
    await db.client.execute(`INSERT INTO "User" (id, email, passwordHash) VALUES ('between', 'b@t', 'x')`);
    const users = await db.prisma.user.findMany({ select: { id: true, emailVerified: true }, orderBy: { id: "asc" } });
    expect(users).toEqual([{ id: "between", emailVerified: true }, { id: "old", emailVerified: true }]);
    expect(await db.prisma.workout.count()).toBe(1);
  });
});

describe("change_password migration", () => {
  const CHANGE_PASSWORD_MIGRATION = "20261231230000_change_password";
  let cleanup: (() => Promise<void>) | undefined;
  afterEach(() => cleanup?.());

  it("keeps accounts and workouts, at the version sessions without one count as", async () => {
    const db = await createTestDb({ upTo: CHANGE_PASSWORD_MIGRATION });
    cleanup = db.cleanup;
    await db.client.executeMultiple(`
      INSERT INTO "User" (id, email, passwordHash) VALUES ('old', 'old@t', 'x');
      INSERT INTO "Workout" (id, userId, name) VALUES ('w', 'old', 'Push');
    `);
    await applyMigration(db.client, CHANGE_PASSWORD_MIGRATION);
    await db.client.execute(`INSERT INTO "User" (id, email, passwordHash) VALUES ('between', 'b@t', 'x')`);
    expect((await db.prisma.user.findMany()).map((u) => u.sessionVersion)).toEqual([0, 0]);
    expect(await db.prisma.workout.count()).toBe(1);
  });
});

describe("password_reset migration", () => {
  let cleanup: (() => Promise<void>) | undefined;
  afterEach(() => cleanup?.());

  it("only adds its tables", async () => {
    const db = await createTestDb({ upTo: "20261231233000_password_reset" });
    cleanup = db.cleanup;
    await db.client.execute(`INSERT INTO "User" (id, email, passwordHash, sessionVersion) VALUES ('old', 'old@t', 'x', 2)`);
    await applyMigration(db.client, "20261231233000_password_reset");
    expect(await db.prisma.user.findMany({ include: { passwordResetTokens: true } })).toMatchObject([
      { id: "old", passwordHash: "x", sessionVersion: 2, passwordResetTokens: [] },
    ]);
  });
});
