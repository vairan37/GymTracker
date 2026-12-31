import { describe, expect, it } from "vitest";
import { readNumber, typeNumber } from "./typing";

describe("typeNumber", () => {
  it("keeps letters, signs and exponents out", () => {
    for (const text of ["12a", "-12", "1e2", "+3", "coucou"]) expect(typeNumber(text, "1", { max: 999 })).toBe("1");
  });

  it("takes whole numbers only, unless decimals are allowed", () => {
    expect(typeNumber("8,", "8", { max: 999 })).toBe("8");
    expect(typeNumber("8.5", "8", { max: 999 })).toBe("8");
    expect(typeNumber("62.5", "62", { max: 999, decimals: 2 })).toBe("62,5");
    expect(typeNumber("62,555", "62,55", { max: 999, decimals: 2 })).toBe("62,55");
    expect(typeNumber("6,2,", "6,2", { max: 999, decimals: 2 })).toBe("6,2");
  });

  it("takes half reps, and no other decimal", () => {
    expect(typeNumber("8,", "8", { max: 999, half: true })).toBe("8,");
    expect(typeNumber("8.5", "8,", { max: 999, half: true })).toBe("8,5");
    expect(typeNumber("8,2", "8,", { max: 999, half: true })).toBe("8,");
    expect(typeNumber("8,55", "8,5", { max: 999, half: true })).toBe("8,5");
  });

  it("stops at the maximum, and can be emptied", () => {
    expect(typeNumber("20", "2", { max: 20 })).toBe("20");
    expect(typeNumber("21", "2", { max: 20 })).toBe("2");
    expect(typeNumber("", "2", { max: 20 })).toBe("");
  });
});

describe("readNumber", () => {
  it("reads a comma, and null for nothing", () => {
    expect(readNumber("62,5")).toBe(62.5);
    expect(readNumber("62,")).toBe(62);
    expect(readNumber("")).toBeNull();
    expect(readNumber(",")).toBeNull();
  });
});
