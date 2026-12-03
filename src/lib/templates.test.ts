import { describe, expect, it } from "vitest";
import { lastDoneByTemplate, templateMuscles, toSimTemplate } from "./templates";

describe("lastDoneByTemplate", () => {
  it("keeps the latest session per template and ignores the rest", () => {
    const m = lastDoneByTemplate([
      { sourceId: "a", date: new Date("2026-11-20T18:00:00Z"), createdAt: new Date("2026-11-20T18:00:00Z") },
      { sourceId: "a", date: null, createdAt: new Date("2026-11-27T18:00:00Z") },
      { sourceId: null, date: new Date("2026-12-01T18:00:00Z"), createdAt: new Date("2026-12-01T18:00:00Z") },
    ]);
    expect(m.get("a")).toEqual(new Date("2026-11-27T18:00:00Z"));
    expect(m.has("b")).toBe(false);
    expect(m.size).toBe(1);
  });
});

describe("templateMuscles", () => {
  it("lists a template's muscles, most exercises first", () => {
    expect(
      templateMuscles([
        { target: "triceps", bodyPart: "upper arms" },
        { target: "pectorals", bodyPart: "chest" },
        { target: "pectorals", bodyPart: "chest" },
        { target: "delts", bodyPart: "shoulders" },
        { target: "abs", bodyPart: "waist" },
      ])
    ).toEqual(["Pectoraux", "Triceps", "Épaules"]);
    expect(templateMuscles([])).toEqual([]);
  });
});

describe("toSimTemplate", () => {
  const ex = { plannedSets: 3, plannedSetType: "normal", dropSteps: 2, dropScope: "last" };
  it("keeps string secondary muscles only", () => {
    const t = toSimTemplate({ id: "t", name: "Push", exercises: [{ ...ex, exercise: { target: "pectorals", bodyPart: "chest", secondaryMuscles: ["triceps", 4, null] } }] });
    expect(t).toMatchObject({ id: "t", name: "Push" });
    expect(t.exercises[0]).toMatchObject({ target: "pectorals", bodyPart: "chest", plannedSets: 3, secondaryMuscles: ["triceps"] });
  });
  it("treats a non-array as no secondary muscle", () => {
    const t = toSimTemplate({ id: "t", name: "Push", exercises: [{ ...ex, exercise: { target: "pectorals", bodyPart: "chest", secondaryMuscles: null } }] });
    expect(t.exercises[0].secondaryMuscles).toEqual([]);
  });
});
