import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { setDisplayName } from "./displayName";

let db: Awaited<ReturnType<typeof createTestDb>>;
beforeEach(async () => {
  db = await createTestDb();
  for (const u of ["me", "other"]) {
    await db.prisma.user.create({ data: { id: u, email: `${u}@t`, passwordHash: "x" } });
  }
});
afterEach(() => db.cleanup());

async function publishOne(ownerId: string) {
  await db.prisma.exercise.create({
    data: {
      id: "custom_x", name: "x", category: "back", bodyPart: "back", equipment: "body weight", target: "lats",
      muscleGroup: "lats", secondaryMuscles: [], instructionsFr: "", instructionStepsFr: [], image: "", gifUrl: "",
      attribution: "", ownerId,
      custom: {
        create: { ownerId, name: "x", muscleGroup: "lats", equipment: "poids-du-corps", instructions: "", publishedAt: new Date() },
      },
    },
  });
}

describe("setDisplayName", () => {
  it("saves a valid name as typed, trimmed", async () => {
    expect(await setDisplayName(db.prisma, "me", "  Vic_Lifts  ")).toEqual({ ok: true, displayName: "Vic_Lifts" });
    const me = await db.prisma.user.findUniqueOrThrow({ where: { id: "me" } });
    expect(me.displayName).toBe("Vic_Lifts");
  });

  it.each(["ab", "a b", "x".repeat(25), "vic@home"])("refuses %j", async (raw) => {
    const res = await setDisplayName(db.prisma, "me", raw);
    expect(res).toMatchObject({ ok: false, reason: "invalid" });
  });

  it("accepts accented letters, digits, dots and dashes", async () => {
    expect(await setDisplayName(db.prisma, "me", "Léa.92-x")).toMatchObject({ ok: true });
  });

  it("refuses a name another user has, whatever the case", async () => {
    await setDisplayName(db.prisma, "other", "vic");
    expect(await setDisplayName(db.prisma, "me", "Vic")).toEqual({ ok: false, reason: "taken" });
  });

  it("lets a user change the case of their own name", async () => {
    await setDisplayName(db.prisma, "me", "vic");
    expect(await setDisplayName(db.prisma, "me", "Vic")).toEqual({ ok: true, displayName: "Vic" });
  });

  it("clears the name when nothing is published", async () => {
    await setDisplayName(db.prisma, "me", "vic");
    expect(await setDisplayName(db.prisma, "me", null)).toEqual({ ok: true, displayName: null });
    expect(await setDisplayName(db.prisma, "me", "   ")).toEqual({ ok: true, displayName: null });
  });

  it("keeps the name while an exercise is published", async () => {
    await setDisplayName(db.prisma, "me", "vic");
    await publishOne("me");
    expect(await setDisplayName(db.prisma, "me", null)).toEqual({ ok: false, reason: "required_while_published" });
  });
});
