import { describe, expect, it } from "vitest";
import { niceTicks } from "./series";

describe("niceTicks", () => {
  it("uses round steps around the data", () => {
    expect(niceTicks([65, 65, 67.5])).toEqual([65, 66, 67, 68]);
    expect(niceTicks([12.5, 75])).toEqual([0, 20, 40, 60, 80]);
  });

  it("opens a flat series around its value, never below zero", () => {
    expect(niceTicks([10, 10])).toEqual([7.5, 10, 12.5]);
    expect(niceTicks([0])).toEqual([0, 0.25]);
    expect(niceTicks([])).toEqual([0, 1]);
  });
});
