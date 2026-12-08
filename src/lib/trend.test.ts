import { describe, expect, it } from "vitest";
import { formatTrend, trendPercent } from "./trend";

describe("trendPercent", () => {
  it("is null without a previous period or from zero", () => {
    expect(trendPercent(5, null)).toBeNull();
    expect(trendPercent(5, 0)).toBeNull();
  });

  it("rounds the change", () => {
    expect(trendPercent(10, 8)).toBe(25);
    expect(trendPercent(70.5, 63)).toBe(12);
  });
});

describe("formatTrend", () => {
  it("formats up, down and flat", () => {
    expect(formatTrend(12)).toEqual({ text: "↗ +12 %", direction: "up" });
    expect(formatTrend(-3)).toEqual({ text: "↘ −3 %", direction: "down" });
    expect(formatTrend(0)).toEqual({ text: "→ 0 %", direction: "flat" });
  });
});
