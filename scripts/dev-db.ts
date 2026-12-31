/**
 * Rebuilds the local dev database from scratch: versioned migrations (the
 * same SQL as Turso), the exercise catalogue, then demo accounts covering
 * the app's cases. Refuses anything but a local file: database.
 *
 *   npm run db:dev
 */
import "./lib/load-env";
import { randomUUID } from "node:crypto";
import { createClient, type Client } from "@libsql/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma";
import { nextDropWeight, plannedSetTypeFor, roundToStep, type SetPlan } from "../src/lib/sets";
import { describeDatabaseUrl } from "./lib/env";
import { readExercises, toExerciseData } from "./lib/exercises";
import { applyMigrations } from "./lib/migrations";
import { customExerciseSchema } from "../src/lib/customExercises";
import { createCustomExercise } from "../src/lib/server/customExercises";

const PASSWORD = "password123";
const BODY_WEIGHT = 75;
const LOAD_STEP = 2.5;

// ---------------------------------------------------------------------------
// Programme: each exercise's planned sets, how it's loaded and how it moves.
// ---------------------------------------------------------------------------

type PlannedExercise = Partial<SetPlan> & {
  exerciseId: string;
  plannedSets: number;
  /** Load at the first session; null = bodyweight without added load. */
  startWeight: number | null;
  /** Load gained per session. */
  progression: number;
  /** Reps per set, cycled — spreads sets over the PR rep ranges. */
  reps: number[];
  /** Logged per side; `rightOffset` makes the right side lighter (asymmetric). */
  unilateral?: boolean;
  rightOffset?: number;
};

const TEMPLATES: Record<string, PlannedExercise[]> = {
  Push: [
    // Drop set on the last set only.
    { exerciseId: "0025", plannedSets: 4, startWeight: 60, progression: 1, reps: [5, 5, 5, 8], plannedSetType: "drop", dropSteps: 3, dropAmount: 20, dropUnit: "percent", dropScope: "last" },
    { exerciseId: "0047", plannedSets: 3, startWeight: 45, progression: 0.5, reps: [10, 10, 8] },
    // Bodyweight: logged without a weight (falls back to the profile body weight).
    { exerciseId: "0251", plannedSets: 3, startWeight: null, progression: 0, reps: [12, 10, 8] },
    // Drop set on every set, dropping by kg.
    { exerciseId: "0201", plannedSets: 3, startWeight: 30, progression: 0.5, reps: [12], plannedSetType: "drop", dropSteps: 2, dropAmount: 5, dropUnit: "kg", dropScope: "all" },
    // Unilateral, same load on both sides.
    { exerciseId: "0334", plannedSets: 3, startWeight: 7.5, progression: 0.25, reps: [15, 12, 12], unilateral: true },
  ],
  Pull: [
    // Bodyweight with the total weight logged (body weight + belt).
    { exerciseId: "0652", plannedSets: 4, startWeight: BODY_WEIGHT, progression: 0.5, reps: [8, 6, 6, 5] },
    { exerciseId: "0027", plannedSets: 4, startWeight: 50, progression: 1, reps: [8] },
    // Unilateral + drop set on the last set, right side weaker.
    { exerciseId: "0294", plannedSets: 3, startWeight: 12.5, progression: 0.25, reps: [12, 10, 10], plannedSetType: "drop", dropSteps: 3, dropAmount: 25, dropUnit: "percent", dropScope: "last", unilateral: true, rightOffset: 2.5 },
  ],
  Jambes: [
    // Heavy triples for the 1-3 rep range.
    { exerciseId: "0043", plannedSets: 5, startWeight: 80, progression: 1.5, reps: [3, 3, 5, 5, 5] },
    { exerciseId: "0585", plannedSets: 3, startWeight: 40, progression: 0.5, reps: [15], plannedSetType: "drop", dropSteps: 3, dropAmount: 15, dropUnit: "percent", dropScope: "all" },
    { exerciseId: "0599", plannedSets: 3, startWeight: 35, progression: 0.5, reps: [12, 10, 10] },
  ],
};

/**
 * Past sessions, laid out on calendar weeks (Monday to Sunday) so the weekly
 * goal (3) reads the same whatever day the seed runs: Push on Monday, Pull on
 * Wednesday, Jambes on Friday, for HISTORY_WEEKS weeks before this one.
 * MISSED_WEEKS have a single session (missed goal): the very first week, so
 * "Tout" opens on a miss, and one recent week that breaks the streak.
 *
 * 15 weeks reach past the "3 mois" period, so both "30j" and "3 mois" start
 * inside a full week of 3 sessions: that week must show as reached, not cut
 * short by the period start (and one of the two always starts mid-week).
 */
const HISTORY_WEEKS = 15;
const MISSED_WEEKS = [HISTORY_WEEKS, 2];
const WEEK_PLAN: Array<[weekday: number, keyof typeof TEMPLATES]> = [
  [0, "Push"],
  [2, "Pull"],
  [4, "Jambes"],
];
const HISTORY: Array<[number, keyof typeof TEMPLATES]> = [];
for (let weeksAgo = HISTORY_WEEKS; weeksAgo >= 1; weeksAgo--) {
  const plan = MISSED_WEEKS.includes(weeksAgo) ? WEEK_PLAN.slice(0, 1) : WEEK_PLAN;
  for (const [weekday, name] of plan) HISTORY.push([daysAgoOf(weeksAgo, weekday), name]);
}

/** Days between today and `weekday` (0 = Monday) of the week `weeksAgo` weeks before this one. */
function daysAgoOf(weeksAgo: number, weekday: number): number {
  const todayWeekday = (new Date().getDay() + 6) % 7;
  return todayWeekday + 7 * weeksAgo - weekday;
}

function planOf(ex: PlannedExercise): SetPlan {
  return {
    plannedSets: ex.plannedSets,
    plannedSetType: ex.plannedSetType ?? "normal",
    dropSteps: ex.dropSteps ?? 3,
    dropAmount: ex.dropAmount ?? 20,
    dropUnit: ex.dropUnit ?? "percent",
    dropScope: ex.dropScope ?? "last",
  };
}

function daysAgo(n: number): Date {
  const d = new Date();
  d.setHours(18, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}

/** Rows for one exercise of one session, drop steps included. */
function setRows(ex: PlannedExercise, workoutExerciseId: string, sessionIndex: number, day: Date, setsDone = ex.plannedSets) {
  const plan = planOf(ex);
  const weight = ex.startWeight == null ? null : roundToStep(ex.startWeight + ex.progression * sessionIndex, LOAD_STEP);
  const rows = [];
  for (let setNumber = 1; setNumber <= setsDone; setNumber++) {
    const reps = ex.reps[(setNumber - 1) % ex.reps.length];
    const setType = plannedSetTypeFor(setNumber, plan);
    const steps = setType === "drop" ? plan.dropSteps : 1;
    const drop = { amount: plan.dropAmount, unit: plan.dropUnit };
    const unilateral = ex.unilateral ?? false;
    let stepWeight = weight;
    let stepWeightRight = unilateral && weight != null ? Math.max(0, weight - (ex.rightOffset ?? 0)) : null;
    for (let dropIndex = 0; dropIndex < steps; dropIndex++) {
      rows.push({
        clientId: randomUUID(),
        workoutExerciseId,
        setNumber,
        setType,
        dropIndex,
        unilateral,
        reps,
        weight: stepWeight,
        // The weaker side manages one rep less when it is lighter.
        repsRight: unilateral ? reps - (ex.rightOffset ? 1 : 0) : null,
        weightRight: stepWeightRight,
        rpe: dropIndex === 0 ? 7 + ((sessionIndex + setNumber) % 5) / 2 : null,
        createdAt: new Date(day.getTime() + (setNumber * 3 + dropIndex) * 60_000),
      });
      if (stepWeight != null) stepWeight = nextDropWeight(stepWeight, drop, LOAD_STEP);
      if (stepWeightRight != null) stepWeightRight = nextDropWeight(stepWeightRight, drop, LOAD_STEP);
    }
  }
  return rows;
}

async function createWorkout(
  prisma: PrismaClient,
  userId: string,
  name: string,
  exercises: PlannedExercise[],
  opts: { isTemplate?: boolean; date?: Date | null; sourceId?: string }
) {
  return prisma.workout.create({
    data: {
      userId,
      name,
      isTemplate: opts.isTemplate ?? false,
      date: opts.date ?? null,
      sourceId: opts.sourceId,
      exercises: {
        create: exercises.map((ex, order) => ({ userId, exerciseId: ex.exerciseId, order, ...planOf(ex) })),
      },
    },
    include: { exercises: { orderBy: { order: "asc" } } },
  });
}

// ---------------------------------------------------------------------------

/** Drops every table in place: a running `npm run dev` keeps its connection and sees the new data. */
async function resetDatabase(client: Client) {
  const objects = await client.execute(
    `SELECT type, name FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%'`
  );
  await client.execute("PRAGMA foreign_keys = OFF");
  for (const { type, name } of objects.rows) {
    await client.execute(`DROP ${type === "view" ? "VIEW" : "TABLE"} IF EXISTS "${String(name)}"`);
  }
  await client.execute("PRAGMA foreign_keys = ON");
}

/** Published by coach@local.dev. Images stand in for Blob uploads (local files, kind "upload"). */
const MARKETPLACE_DEMO: [name: string, muscleGroup: string, equipment: string, instructions: string, gif: string | null][] = [
  ["Pendulum squat", "quadriceps", "machine", "Dos et épaules calés contre les appuis\nDescendre lentement, genoux vers l'avant\nRemonter sans verrouiller les genoux", "/media/videos/0743-Qa55kX1.gif"],
  ["JM press Smith", "triceps", "barre", "Prise serrée, coudes vers l'avant\nDescendre la barre vers le menton\nPousser en dépliant les coudes", "/media/videos/0751-WcHl7ru.gif"],
  ["RDL machine verticale", "ischios", "machine", "Hanches en arrière, dos plat\nDescendre jusqu'à l'étirement des ischios\nRemonter en poussant les hanches", "/media/videos/0578-GUT8I22.gif"],
  ["Sissy squat machine", "quadriceps", "machine", "Talons calés, tibias contre le coussin\nPencher le buste en arrière en fléchissant les genoux", null],
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url?.startsWith("file:")) {
    throw new Error(
      `db:dev ne s'exécute que sur une base locale (file:…), pas sur ${describeDatabaseUrl(url)}.\n` +
        `Ajoute DATABASE_URL="file:./prisma/dev.db" dans .env.development.local.`
    );
  }
  console.log(`Base : ${url}`);

  const client = createClient({ url });
  await resetDatabase(client);
  const migrations = await applyMigrations(client);
  console.log(`✓ ${migrations.length} migrations appliquées`);

  const prisma = new PrismaClient({ adapter: new PrismaLibSQL({ url }) });
  try {
    const exercises = await readExercises();
    await prisma.exercise.createMany({ data: exercises.map((ex) => ({ id: ex.id, ...toExerciseData(ex) })) });
    console.log(`✓ ${exercises.length} exercices`);

    const passwordHash = await bcrypt.hash(PASSWORD, 10);

    // Main demo account: templates, 15 weeks of history, a session in progress.
    const user = await prisma.user.create({
      data: {
        email: "test@local.dev",
        passwordHash,
        bodyWeightKg: BODY_WEIGHT,
        weightStepKg: LOAD_STEP,
        weeklyGoal: 3,
        privacyAcceptedAt: new Date(),
      },
    });
    const templates: Record<string, { id: string }> = {};
    for (const [name, exs] of Object.entries(TEMPLATES)) {
      templates[name] = await createWorkout(prisma, user.id, name, exs, { isTemplate: true });
    }

    let setCount = 0;
    const sessionsDone: Record<string, number> = {};
    for (const [ago, name] of HISTORY) {
      const index = (sessionsDone[name] = (sessionsDone[name] ?? -1) + 1);
      const day = daysAgo(ago);
      const workout = await createWorkout(prisma, user.id, name, TEMPLATES[name], { date: day, sourceId: templates[name].id });
      const rows = workout.exercises.flatMap((we, i) => setRows(TEMPLATES[name][i], we.id, index, day));
      await prisma.setLog.createMany({ data: rows });
      setCount += rows.length;
    }

    // Today: Pull in progress (2 sets of 4 on the first exercise), and Jambes planned for tomorrow.
    const inProgress = await createWorkout(prisma, user.id, "Pull", TEMPLATES.Pull, { date: daysAgo(0), sourceId: templates.Pull.id });
    await prisma.setLog.createMany({
      data: setRows(TEMPLATES.Pull[0], inProgress.exercises[0].id, sessionsDone.Pull + 1, daysAgo(0), 2),
    });
    await createWorkout(prisma, user.id, "Jambes", TEMPLATES.Jambes, { date: daysAgo(-1), sourceId: templates.Jambes.id });
    // Sets were bulk-inserted, bypassing the sync that maintains lastSetAt.
    await client.execute(
      `UPDATE "WorkoutExercise" SET "lastSetAt" = (SELECT MAX("createdAt") FROM "SetLog" WHERE "SetLog"."workoutExerciseId" = "WorkoutExercise"."id")`
    );
    console.log(`✓ test@local.dev : ${Object.keys(TEMPLATES).length} gabarits, ${HISTORY.length} séances passées (${setCount} lignes), 1 en cours, 1 prévue`);

    // Marketplace: coach_demo publishes exercises the catalogue lacks; test@ copies one; one is reported.
    await prisma.user.update({ where: { id: user.id }, data: { displayName: "test_demo" } });
    const coach = await prisma.user.create({
      data: { email: "coach@local.dev", passwordHash, displayName: "coach_demo", privacyAcceptedAt: new Date() },
    });
    const published: Record<string, string> = {};
    for (const [name, muscleGroup, equipment, instructions, gif] of MARKETPLACE_DEMO) {
      const input = customExerciseSchema.parse({ name, muscleGroup, equipment, instructions, imageUrl: "" });
      const res = await createCustomExercise(prisma, coach.id, input, gif ? { url: gif, kind: "upload" } : null);
      if (!res.ok) throw new Error(`${name} : trop proche de ${res.similarTo}`);
      await prisma.customExercise.update({ where: { exerciseId: res.exerciseId }, data: { publishedAt: daysAgo(Object.keys(published).length * 2) } });
      published[name] = res.exerciseId;
    }
    const source = await prisma.customExercise.findUniqueOrThrow({ where: { exerciseId: published["Pendulum squat"] } });
    const copyInput = customExerciseSchema.parse({ name: source.name, muscleGroup: source.muscleGroup, equipment: source.equipment, instructions: source.instructions, imageUrl: "" });
    await createCustomExercise(prisma, user.id, copyInput, source.imageUrl ? { url: source.imageUrl, kind: "upload" } : null, { sourceId: source.id });
    const reported = await prisma.customExercise.findUniqueOrThrow({ where: { exerciseId: published["Sissy squat machine"] } });
    await prisma.exerciseReport.create({ data: { customExerciseId: reported.id, reporterId: user.id } });
    console.log(`✓ coach@local.dev : ${MARKETPLACE_DEMO.length} exercices publiés (test@ en a ajouté 1 et signalé 1)`);

    // Empty account, created before the privacy checkbox existed.
    await prisma.user.create({ data: { email: "vide@local.dev", passwordHash } });
    console.log("✓ vide@local.dev : compte sans données");

    // Signed up, address not confirmed: only sees the waiting screen.
    await prisma.user.create({ data: { email: "attente@local.dev", passwordHash, emailVerified: false, privacyAcceptedAt: new Date() } });
    console.log("✓ attente@local.dev : e-mail à confirmer");

    console.log(`\nMot de passe des comptes : ${PASSWORD}`);
  } finally {
    await prisma.$disconnect();
    client.close();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
