import { describe, expect, it } from "vitest";
import { isEquipmentKey, isMuscleSlug } from "./customExercises";
import { isSetType, parseSetType } from "./sets";
import { isPeriodKey, isExerciseSort } from "./stats";
import { stringListOf } from "./templates";

describe("type guards", () => {
  it("accept only the known values", () => {
    expect(isSetType("drop")).toBe(true);
    expect(isSetType("superset")).toBe(false);
    expect(isSetType(null)).toBe(false);
    expect(parseSetType("superset")).toBe("normal");
    expect(isPeriodKey("3m")).toBe(true);
    expect(isPeriodKey("1an")).toBe(false);
    expect(isExerciseSort("frequent")).toBe(true);
    expect(isExerciseSort("name")).toBe(false);
    expect(isEquipmentKey("halteres")).toBe(true);
    expect(isEquipmentKey("dumbbell")).toBe(false);
    expect(isMuscleSlug("toString")).toBe(false);
  });

  it("stringListOf keeps only the strings of a JSON array", () => {
    expect(stringListOf(["a", 1, null, "b"])).toEqual(["a", "b"]);
    expect(stringListOf({ a: 1 })).toEqual([]);
    expect(stringListOf(null)).toEqual([]);
  });
});
