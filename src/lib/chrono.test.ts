import { describe, expect, it } from "vitest";
import { elapsedSec, parseChrono } from "./chrono";

describe("chrono", () => {
  it("counts whole seconds from the start, from the clock", () => {
    expect(elapsedSec({ key: "a", startedAt: 1_000 }, 61_999)).toBe(60);
    expect(elapsedSec({ key: "a", startedAt: 5_000 }, 1_000)).toBe(0);
  });

  it("caps at 24 h", () => {
    expect(elapsedSec({ key: "a", startedAt: 0 }, 3 * 24 * 3600 * 1000)).toBe(24 * 3600);
  });

  it("reads only a well-formed stored chrono", () => {
    expect(parseChrono('{"key":"we1","startedAt":123}')).toEqual({ key: "we1", startedAt: 123 });
    expect(parseChrono(null)).toBeNull();
    expect(parseChrono("nope")).toBeNull();
    expect(parseChrono('{"key":1,"startedAt":"x"}')).toBeNull();
  });
});
