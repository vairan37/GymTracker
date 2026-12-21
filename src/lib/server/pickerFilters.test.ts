import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { exerciseFilterWhere } from "./pickerFilters";
import { matchesPickerFilters, parsePickerFilters, pickerFilterParams } from "@/lib/pickerFilters";

let db: Awaited<ReturnType<typeof createTestDb>>;
beforeEach(async () => {
  db = await createTestDb();
  const rows = [
    ["bench", "chest", "pectorals", "barbell"],
    ["curl", "upper arms", "biceps", "dumbbell"],
    ["pushdown", "upper arms", "triceps", "cable"],
    ["squat", "upper legs", "quads", "smith machine"],
    ["band walk", "upper legs", "abductors", "band"],
    // A custom one with the « Autres » equipment, and an unknown target (zone from its body part).
    ["odd", "back", "mystery", "other"],
  ] as const;
  for (const [name, bodyPart, target, equipment] of rows) {
    await db.prisma.exercise.create({
      data: {
        id: name, name, category: bodyPart, bodyPart, equipment, target, muscleGroup: target,
        secondaryMuscles: [], instructionsFr: "", instructionStepsFr: [], image: "", gifUrl: "", attribution: "",
      },
    });
  }
});
afterEach(() => db.cleanup());

async function names(zones: string[], equipment: string[]) {
  const f = parsePickerFilters(new URLSearchParams({ zone: zones.join(","), equip: equipment.join(",") }));
  const rows = await db.prisma.exercise.findMany({ where: { AND: exerciseFilterWhere(f) }, orderBy: { name: "asc" } });
  const server = rows.map((r) => r.name);
  // The offline picker filters on the device: same answer as the server, always.
  const all = await db.prisma.exercise.findMany({ orderBy: { name: "asc" } });
  expect(all.filter((e) => matchesPickerFilters(e, f)).map((e) => e.name)).toEqual(server);
  return server;
}

describe("picker filters", () => {
  it("no filter keeps everything", async () => {
    expect(await names([], [])).toHaveLength(6);
  });

  it("filters by zone, several zones adding up", async () => {
    expect(await names(["bras"], [])).toEqual(["curl", "pushdown"]);
    expect(await names(["bras", "pecs"], [])).toEqual(["bench", "curl", "pushdown"]);
    expect(await names(["jambes"], [])).toEqual(["band walk", "squat"]);
  });

  it("puts an unknown target in its body part's zone", async () => {
    expect(await names(["dos"], [])).toEqual(["odd"]);
  });

  it("filters by equipment group, « Autres » catching unlisted values", async () => {
    expect(await names([], ["machine"])).toEqual(["squat"]);
    expect(await names([], ["autres"])).toEqual(["band walk", "odd"]);
    expect(await names([], ["barre", "halteres"])).toEqual(["bench", "curl"]);
  });

  it("combines zone and equipment", async () => {
    expect(await names(["bras"], ["poulie"])).toEqual(["pushdown"]);
  });

  it("ignores unknown values and round-trips through the URL", () => {
    const f = parsePickerFilters(new URLSearchParams({ zone: "bras,nope", equip: "x,poulie" }));
    expect(f).toEqual({ zones: ["bras"], equipment: ["poulie"] });
    expect(parsePickerFilters(new URLSearchParams(pickerFilterParams(f)))).toEqual(f);
    expect(pickerFilterParams({ zones: [], equipment: [] })).toEqual({});
  });
});
