import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb, seedWorkoutExercise } from "@/test/sqlite";
import { hashPassword, MAX_ATTEMPTS } from "@/lib/server/password";
import { addressKey } from "@/lib/server/emailLinks";
import { checkToken } from "@/lib/server/sessionToken";

// The real routes over a real database; the cookie, the emails, the file store and QStash are faked.
const fake = vi.hoisted(() => ({
  prisma: null as unknown,
  session: null as unknown,
  mails: [] as { to: string }[],
  mailFails: false,
  cancelled: [] as string[],
  files: new Map<string, string>(),
  storeFails: false,
}));
vi.mock("@/lib/db", () => ({ get prisma() { return fake.prisma; } }));
vi.mock("@/auth", () => ({ auth: async () => fake.session }));
vi.mock("@/lib/server/email", async (original) => ({
  ...(await original<object>()),
  sendEmail: async (mail: { to: string }) => {
    if (fake.mailFails) throw new Error("mail");
    fake.mails.push(mail);
  },
}));
vi.mock("@/lib/server/push", () => ({ cancelMessage: async (id: string) => void fake.cancelled.push(id) }));
vi.mock("@vercel/blob", () => ({
  list: async ({ prefix }: { prefix: string }) => {
    if (fake.storeFails) throw new Error("store");
    return { blobs: [...fake.files].filter(([, p]) => p.startsWith(prefix)).map(([url, pathname]) => ({ url, pathname })), hasMore: false };
  },
  del: async (urls: string[]) => urls.forEach((u) => fake.files.delete(u)),
}));
const later = vi.hoisted(() => [] as (() => Promise<void>)[]);
vi.mock("next/server", async (original) => ({ ...(await original<object>()), after: (work: () => Promise<void>) => void later.push(work) }));

import { POST as sync } from "@/app/api/sync/route";
import { GET as cron } from "@/app/api/cron/deleted-accounts/route";
import { POST as askDeleted } from "../deleted/route";
import { GET as download } from "../export/route";
import { POST } from "./route";

const A = "caaaaaaaaaaaaaaaaaaaaaaaa";
const B = "cbbbbbbbbbbbbbbbbbbbbbbbb";
const PASSWORD = "ancien-secret";
const req = (body: unknown) => new NextRequest("https://gym.test/api", { method: "POST", body: JSON.stringify(body) });
const remove = (body: unknown = { current: PASSWORD }) => POST(req(body));
const runLater = async () => { for (const work of later.splice(0)) await work(); };
const upload = (id: string) => `https://store.test/exercises/${id}/image.webp`;

let db: Awaited<ReturnType<typeof createTestDb>>;

/** One row at least in every table an account can fill. */
async function fill(id: string) {
  const p = db.prisma;
  const email = `${id}@t.fr`;
  await p.user.create({ data: { id, email, displayName: `nom_${id}`, passwordHash: await hashPassword(PASSWORD) } });
  const we = await seedWorkoutExercise(p, id);
  await p.setLog.create({ data: { clientId: `set-${id}`, workoutExerciseId: we.id, setNumber: 1, reps: 8, weight: 60, clientUpdatedAt: new Date() } });
  const exerciseId = `custom_${id}`;
  const base = { category: "strength", bodyPart: "chest", equipment: "barbell", target: "pectorals", muscleGroup: "chest", secondaryMuscles: [], instructionsFr: "", instructionStepsFr: [], gifUrl: "", attribution: "" };
  await p.exercise.create({ data: { ...base, id: exerciseId, name: `Perso ${id}`, image: upload(id), ownerId: id } });
  await p.customExercise.create({ data: { id: `ce-${id}`, exerciseId, ownerId: id, name: `Perso ${id}`, muscleGroup: "chest", equipment: "barbell", instructions: "", imageUrl: upload(id), imageKind: "upload", publishedAt: new Date() } });
  // Used in its own session: the database refuses to delete it while it is.
  await p.workoutExercise.create({ data: { workoutId: we.workoutId, userId: id, exerciseId, order: 1, plannedSets: 3 } });
  await p.exerciseNote.create({ data: { userId: id, exerciseId: "ex-1", text: "siège 4", clientUpdatedAt: new Date() } });
  await p.tombstone.create({ data: { userId: id, entity: "workout", entityId: `gone-${id}` } });
  await p.pushSubscription.create({ data: { userId: id, endpoint: `https://push.test/${id}`, p256dh: "k", auth: "k", restMessageId: `msg-${id}` } });
  await p.featureRequest.create({ data: { userId: id, page: "other", category: "idea", title: "t", description: "d" } });
  await p.emailSend.create({ data: { userId: id } });
  await p.passwordAttempt.create({ data: { userId: id } });
  const token = { userId: id, email, expiresAt: new Date() };
  await p.emailVerificationToken.create({ data: { ...token, tokenHash: `v-${id}` } });
  await p.passwordResetToken.create({ data: { ...token, tokenHash: `r-${id}` } });
  await p.passwordResetRequest.create({ data: { addressHash: addressKey(email), sends: true } });
  await p.loginAttempt.create({ data: { addressHash: addressKey(email) } });
  fake.files.set(upload(id), `exercises/${id}/image.webp`);
}

type Dump = Record<string, string[]>;
/** Every table of the database, whatever is added to it later. */
async function dump(): Promise<Dump> {
  const tables = await db.client.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_%' ESCAPE '\\'");
  const out: Dump = {};
  for (const { name } of tables.rows) {
    const { rows, columns } = await db.client.execute(`SELECT * FROM "${name}"`);
    out[name as string] = rows.map((r) => JSON.stringify(columns.map((c) => r[c]))).sort();
  }
  return out;
}
const ofA = (row: string) => row.includes(A) || row.includes(addressKey(`${A}@t.fr`));
const pick = (d: Dump, keep: (row: string) => boolean, ...without: string[]) =>
  Object.fromEntries(Object.entries(d).filter(([t]) => !without.includes(t)).map(([t, rows]) => [t, rows.filter(keep)]));

let logged: string[];
beforeEach(async () => {
  vi.stubEnv("AUTH_SECRET", "test-secret");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test");
  vi.stubEnv("CRON_SECRET", "cron-secret");
  db = await createTestDb();
  Object.assign(fake, { prisma: db.prisma, session: { user: { id: A, sessionVersion: 0 } }, mails: [], mailFails: false, cancelled: [], files: new Map(), storeFails: false });
  later.length = 0;
  await fill(A);
  await fill(B);
  logged = [];
  for (const level of ["log", "warn", "error"] as const) vi.spyOn(console, level).mockImplementation((...a) => void logged.push(a.join(" ")));
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  await db.cleanup();
});

describe("POST /api/account/delete", () => {
  it("leaves nothing of the account in any table, and the other's rows as they were", async () => {
    const before = await dump();
    // A table added later without a row here fails this test: fill() must cover it.
    const empty = Object.entries(pick(before, ofA)).filter(([, rows]) => rows.length === 0).map(([t]) => t);
    expect(empty.sort()).toEqual(["DeletedAccount", "ExerciseReport"]);

    const res = await remove();
    expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
    const after = await dump();
    expect(Object.entries(pick(after, ofA)).filter(([, rows]) => rows.length > 0).map(([t]) => t)).toEqual(["DeletedAccount"]);
    expect(after.DeletedAccount).toHaveLength(1);
    expect(after.DeletedAccount[0]).not.toContain("@");
    expect(pick(after, () => true, "DeletedAccount")).toEqual(pick(before, (r) => !ofA(r), "DeletedAccount"));

    await runLater();
    expect([...fake.files.keys()]).toEqual([upload(B)]);
    expect(fake.mails.map((m) => m.to)).toEqual([`${A}@t.fr`]);
    expect(fake.cancelled).toEqual([`msg-${A}`]);
    expect((await db.prisma.deletedAccount.findFirst())?.filesDeletedAt).not.toBeNull();
  });

  it("refuses a wrong password, no password, no session, and an id in the body", async () => {
    const before = await dump();
    expect((await remove({ current: "pas-le-bon" })).status).toBe(400);
    expect((await remove({})).status).toBe(400);
    expect((await remove(null)).status).toBe(400);
    for (const session of [null, { user: { id: A, emailPending: true } }, { user: { id: A, sessionVersion: 7 } }]) {
      fake.session = session;
      expect((await remove()).status).toBe(401);
    }
    expect(pick(await dump(), () => true, "PasswordAttempt")).toEqual(pick(before, () => true, "PasswordAttempt"));

    // The account deleted is the session's, whatever the body says.
    fake.session = { user: { id: A, sessionVersion: 0 } };
    expect((await remove({ current: PASSWORD, userId: B, id: B })).status).toBe(200);
    expect((await db.prisma.user.findMany()).map((u) => u.id)).toEqual([B]);
    expect(logged.join()).not.toContain(PASSWORD);
  });

  it("limits the tries, even sent at once, the right password included", async () => {
    await db.prisma.passwordAttempt.deleteMany();
    const all = await Promise.all(Array.from({ length: MAX_ATTEMPTS + 3 }, () => remove({ current: "pas-le-bon" })));
    expect(all.filter((r) => r.status === 429)).toHaveLength(3);
    const res = await remove();
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(await db.prisma.user.count()).toBe(2);
  });

  it("deletes nothing when any step fails", async () => {
    const before = await dump();
    const steps = Object.entries(pick(before, ofA)).filter(([, rows]) => rows.length > 0).map(([t]) => [t, "DELETE"]);
    expect(steps.length).toBeGreaterThan(12);
    for (const [table, event] of [...steps, ["DeletedAccount", "INSERT"]]) {
      // PasswordAttempt: only the account's removal, not the purge of old tries.
      await db.client.execute(`CREATE TRIGGER fail BEFORE ${event} ON "${table}" BEGIN SELECT RAISE(ABORT, 'broken'); END`);
      await db.prisma.passwordAttempt.updateMany({ data: { createdAt: new Date() } });
      const status = (await remove()).status;
      await db.client.execute("DROP TRIGGER fail");
      await db.client.execute(`DELETE FROM "PasswordAttempt" WHERE "userId" = '${A}'`);
      await db.prisma.passwordAttempt.create({ data: { userId: A } });
      expect([table, status]).toEqual([table, 503]);
      expect(pick(await dump(), () => true, "PasswordAttempt")).toEqual(pick(before, () => true, "PasswordAttempt"));
    }
    expect(later).toHaveLength(0);
    expect((await remove()).status).toBe(200);
  });

  it("refuses the old token afterwards, sync included, which recreates nothing", async () => {
    const find = (id: string) => db.prisma.user.findUnique({ where: { id } });
    expect(await checkToken({ id: A, sessionVersion: 0 }, find)).not.toBeNull();
    await remove();
    expect(await checkToken({ id: A, sessionVersion: 0 }, find)).toBeNull();
    // Even with the session let through (a request already past the check).
    const before = await dump();
    const put = { kind: "workout.put", at: new Date().toISOString(), id: "w-new", name: "Push", date: null, isTemplate: true, sortOrder: 0, sourceId: null, createdAt: new Date().toISOString() };
    const res = await sync(req({ userId: A, since: null, ops: [put] })).catch(() => null);
    expect(res?.status ?? 500).toBeGreaterThanOrEqual(400);
    expect((await download()).status).toBe(401);
    expect((await remove()).status).toBe(401);
    expect(await dump()).toEqual(before);
  });

  it("two at once: one deletes, the other is refused", async () => {
    const statuses = (await Promise.all([remove(), remove()])).map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(await db.prisma.deletedAccount.count()).toBe(1);
  });

  it("leaves the copies others made, their image and their sessions, without author", async () => {
    const copy = { muscleGroup: "chest", equipment: "barbell", instructions: "" };
    await db.prisma.customExercise.update({ where: { id: `ce-${B}` }, data: { ...copy, sourceId: `ce-${A}`, publishedAt: null } });
    await remove();
    await runLater();
    const kept = await db.prisma.customExercise.findUniqueOrThrow({ where: { id: `ce-${B}` } });
    expect(kept).toMatchObject({ sourceId: null, ownerId: B, imageUrl: upload(B) });
    expect(await db.prisma.workoutExercise.count({ where: { exerciseId: `custom_${B}` } })).toBe(1);
    expect(fake.files.has(upload(B))).toBe(true);
  });

  it("keeps another's session whole even if it holds one of the account's exercises", async () => {
    const theirs = await db.prisma.workout.findFirstOrThrow({ where: { userId: B } });
    await db.prisma.workoutExercise.create({ data: { workoutId: theirs.id, userId: B, exerciseId: `custom_${A}`, order: 2, plannedSets: 3 } });
    expect((await remove()).status).toBe(200);
    await runLater();
    expect(await db.prisma.workoutExercise.count({ where: { workoutId: theirs.id } })).toBe(3);
    expect(await db.prisma.exercise.findUnique({ where: { id: `custom_${A}` } })).toMatchObject({ ownerId: null });
    // Still shown there: its image stays.
    expect(fake.files.has(upload(A))).toBe(true);
  });

  it("stands when the email and the images fail; the daily run finishes the images", async () => {
    Object.assign(fake, { mailFails: true, storeFails: true });
    expect((await remove()).status).toBe(200);
    await runLater();
    expect(await db.prisma.user.findUnique({ where: { id: A } })).toBeNull();
    expect((await db.prisma.deletedAccount.findFirst())?.filesDeletedAt).toBeNull();
    expect(fake.files.size).toBe(2);
    expect(logged.join()).not.toContain("@t.fr");

    const call = (authorization?: string) => cron(new NextRequest("https://gym.test/api/cron", { headers: authorization ? { authorization } : {} }));
    for (const bad of [undefined, "Bearer nope", "Bearer "]) expect((await call(bad)).status).toBe(401);
    expect(fake.files.size).toBe(2);
    expect((await call("Bearer cron-secret")).status).toBe(500); // still down
    fake.storeFails = false;
    const res = await call("Bearer cron-secret");
    expect([res.status, await res.json()]).toEqual([200, { emptied: 1, failed: 0, forgotten: 0 }]);
    expect([...fake.files.keys()]).toEqual([upload(B)]);
    vi.stubEnv("CRON_SECRET", "");
    expect((await call("Bearer ")).status).toBe(401);
  });
});

describe("POST /api/account/deleted", () => {
  it("says yes for an account deleted here only, without a session", async () => {
    await remove();
    fake.session = null;
    const res = await askDeleted(req({ ids: [A, B, "cinconnu"] }));
    expect(await res.json()).toEqual({ deleted: [A] });
    for (const bad of [null, {}, { ids: [] }, { ids: [1] }]) expect((await askDeleted(req(bad))).status).toBe(400);
  });
});

describe("GET /api/account/export", () => {
  it("holds the account's data, versioned, and nothing of another's nor any secret", async () => {
    const res = await download();
    const text = await res.text();
    expect(res.headers.get("Content-Disposition")).toMatch(/^attachment; filename="gymtracker-\d{4}-\d\d-\d\d\.json"$/);
    const data = JSON.parse(text);
    expect(data).toMatchObject({ format: "gymtracker-export", version: 1, profile: { email: `${A}@t.fr` } });
    expect(data.sessions.length + data.templates.length).toBe(1);
    expect(text).toContain("siège 4");
    expect(data.customExercises).toHaveLength(1);
    expect(data.featureRequests).toHaveLength(1);
    expect(text).not.toContain(B);
    for (const secret of ["passwordHash", "$2", "tokenHash", "p256dh", "push.test"]) expect(text).not.toContain(secret);
    fake.session = null;
    expect((await download()).status).toBe(401);
  });
});
