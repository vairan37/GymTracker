import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MUSCLE_GROUPS, MUSCLE_ZONES, isMuscleSlug, muscleGroupOf } from "./muscles";

const catalog = JSON.parse(readFileSync(new URL("../../../data/exercises.json", import.meta.url), "utf8")) as {
  id: string;
  target: string;
  body_part: string;
}[];

describe("MUSCLE_GROUPS", () => {
  it("maps every target of the exercise catalog explicitly (no fallback needed)", () => {
    const mapped = new Set<string>(MUSCLE_GROUPS.flatMap((g) => g.targets));
    const missing = [...new Set(catalog.map((e) => e.target))].filter((t) => !mapped.has(t));
    expect(missing).toEqual([]);
  });

  it("never maps a target to two groups", () => {
    const targets = MUSCLE_GROUPS.flatMap((g) => g.targets);
    expect(new Set(targets).size).toBe(targets.length);
  });

  it("uses unique URL-safe slugs: lowercase ASCII, no spaces or accents", () => {
    const slugs = MUSCLE_GROUPS.map((g) => g.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(encodeURIComponent(slug)).toBe(slug);
    }
  });

  it("puts every group in a known zone", () => {
    const zones = new Set<string>(MUSCLE_ZONES.map((z) => z.key));
    for (const g of MUSCLE_GROUPS) expect(zones.has(g.zone)).toBe(true);
  });
});

describe("muscleGroupOf", () => {
  it("uses the primary target", () => {
    expect(muscleGroupOf({ target: "pectorals", bodyPart: "chest" })).toBe("pectoraux");
    expect(muscleGroupOf({ target: "glutes", bodyPart: "upper legs" })).toBe("fessiers");
    expect(muscleGroupOf({ target: "spine", bodyPart: "back" })).toBe("dos");
  });

  it("falls back to the body part for an unknown target", () => {
    expect(muscleGroupOf({ target: "rhomboids", bodyPart: "back" })).toBe("dos");
    expect(muscleGroupOf({ target: "?", bodyPart: "lower legs" })).toBe("mollets");
  });

  it("always returns a group, even with nothing known", () => {
    expect(isMuscleSlug(muscleGroupOf({ target: "?", bodyPart: "?" }))).toBe(true);
  });

  it("assigns every catalog exercise to a group", () => {
    for (const e of catalog) expect(isMuscleSlug(muscleGroupOf({ target: e.target, bodyPart: e.body_part }))).toBe(true);
  });
});
