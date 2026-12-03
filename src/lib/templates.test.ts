import { describe, expect, it } from "vitest";
import { lastDoneByTemplate, templateMuscles } from "./templates";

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
