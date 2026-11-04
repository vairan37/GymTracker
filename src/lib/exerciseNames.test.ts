import { describe, expect, it } from "vitest";
import { findSimilarName, levenshtein, normalizeExerciseName } from "./exerciseNames";

describe("normalizeExerciseName", () => {
  it("ignores case, accents, punctuation and extra spaces", () => {
    expect(normalizeExerciseName("  Développé-Couché  (Haltères) ")).toBe("developpe couche halteres");
  });
});

describe("levenshtein", () => {
  it("counts single-character edits", () => {
    expect(levenshtein("pompe", "pompes")).toBe(1);
    expect(levenshtein("kitten", "sitting")).toBe(3);
    expect(levenshtein("", "abc")).toBe(3);
  });
});

describe("findSimilarName", () => {
  const existing = ["barbell bench press", "Pompes diamant", "pull-up"];

  it("matches the same name with another case or accents", () => {
    expect(findSimilarName("POMPES DIAMANT", existing)).toBe("Pompes diamant");
    expect(findSimilarName("pompés diamant", existing)).toBe("Pompes diamant");
  });

  it("matches a small typo or a plural", () => {
    expect(findSimilarName("barbel bench press", existing)).toBe("barbell bench press");
    expect(findSimilarName("pull-ups", existing)).toBe("pull-up");
  });

  it("matches the same words in another order", () => {
    expect(findSimilarName("bench press barbell", existing)).toBe("barbell bench press");
  });

  it("lets a genuinely different name through", () => {
    expect(findSimilarName("dumbbell bench press", existing)).toBeNull();
    expect(findSimilarName("chin-up", existing)).toBeNull();
    expect(findSimilarName("Pompes larges", existing)).toBeNull();
  });

  it("is strict on short names, where one letter changes the exercise", () => {
    expect(findSimilarName("dip", ["dips"])).toBe("dips");
    expect(findSimilarName("row", ["dip"])).toBeNull();
  });
});
