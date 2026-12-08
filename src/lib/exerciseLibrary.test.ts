import { describe, expect, it } from "vitest";
import type { UserSetLogRow } from "@/lib/stats";
import { libraryHref, practiceByExercise, splitPractised, zoneCounts, zoneOfExercise } from "./exerciseLibrary";

const day1 = new Date("2026-11-20T12:00:00Z");
const day2 = new Date("2026-11-27T12:00:00Z");

function row(over: Partial<UserSetLogRow>): UserSetLogRow {
  return {
    workoutExerciseId: "we",
    setNumber: 1,
    setType: "normal",
    dropIndex: 0,
    unilateral: false,
    repsRight: null,
    weightRight: null,
    exerciseId: "bench",
    exerciseName: "Bench",
    target: "pectorals",
    equipment: "barbell",
    weight: 60,
    reps: 8,
    createdAt: day1,
    workoutId: "w1",
    workoutName: "Push",
    day: day1,
    ...over,
  };
}

describe("practiceByExercise — « ton record » in the library", () => {
  it("keeps the best load, the session count and the last day", () => {
    const m = practiceByExercise(
      [
        row({}),
        row({ workoutExerciseId: "we2", workoutId: "w2", weight: 70, createdAt: day2, day: day2 }),
        row({ exerciseId: "dip", exerciseName: "Dip", equipment: "body weight", weight: null, workoutExerciseId: "we3" }),
      ],
      80
    );
    expect(m.get("bench")).toEqual({ record: 70, sessions: 2, lastDay: day2 });
    expect(m.get("dip")).toMatchObject({ sessions: 1, lastDay: day1 });
  });
});

describe("zoneOfExercise", () => {
  it("uses the target, then the body part", () => {
    expect(zoneOfExercise({ target: "pectorals", bodyPart: "chest" })).toBe("pecs");
    expect(zoneOfExercise({ target: "unknown", bodyPart: "upper legs" })).toBe("jambes");
  });
});

describe("zoneCounts", () => {
  it("keeps the 7 zones in order, zeros included", () => {
    const c = zoneCounts([
      { target: "lats", bodyPart: "back" },
      { target: "lats", bodyPart: "back" },
    ]);
    expect(c.map((z) => z.key)).toEqual(["pecs", "dos", "epaules", "bras", "abdos", "jambes", "cardio"]);
    expect(c.find((z) => z.key === "dos")?.count).toBe(2);
    expect(c.find((z) => z.key === "pecs")?.count).toBe(0);
  });
});

describe("splitPractised", () => {
  it("puts practised first, most recent first", () => {
    const practice = new Map([
      ["b", { record: 50, sessions: 1, lastDay: new Date("2026-12-01T12:00:00Z") }],
      ["c", { record: null, sessions: 2, lastDay: new Date("2026-12-03T12:00:00Z") }],
    ]);
    const { practised, others } = splitPractised([{ id: "a" }, { id: "b" }, { id: "c" }], practice);
    expect(practised.map((e) => e.id)).toEqual(["c", "b"]);
    expect(others.map((e) => e.id)).toEqual(["a"]);
  });
});

describe("libraryHref", () => {
  it("keeps the library filters only", () => {
    expect(libraryHref("42", { zone: "dos", periode: "7j", q: "", equipment: "barbell" })).toBe(
      "/exercises/42?zone=dos&equipment=barbell"
    );
    expect(libraryHref(null, {})).toBe("/exercises");
  });
});
