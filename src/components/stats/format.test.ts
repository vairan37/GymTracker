import { describe, expect, it } from "vitest";
import { describeSets, formatDayDate } from "./format";

const step = (reps: number | null, weight: number | null, right?: [number, number]) => ({
  reps,
  weight,
  unilateral: right != null,
  repsRight: right?.[1] ?? null,
  weightRight: right?.[0] ?? null,
});

describe("describeSets", () => {
  it("groups identical consecutive sets", () => {
    expect(describeSets([{ steps: [step(8, 60)] }, { steps: [step(8, 60)] }, { steps: [step(8, 60)] }, { steps: [step(6, 65)] }])).toBe(
      "3 × 8 @ 60 kg, 6 @ 65 kg"
    );
  });

  it("chains drop steps and splits sides", () => {
    expect(describeSets([{ steps: [step(8, 60), step(10, 45)] }])).toBe("8 @ 60 kg → 10 @ 45 kg");
    expect(describeSets([{ steps: [step(10, 12, [10, 9])] }])).toBe("G 10 @ 12 kg / D 9 @ 10 kg");
  });

  it("says PDC for an unloaded bodyweight set", () => {
    expect(describeSets([{ steps: [step(8, null)] }, { steps: [step(8, null)] }], "kg", true)).toBe("2 × 8 @ PDC");
    expect(describeSets([{ steps: [step(8, null)] }])).toBe("8 @ –");
  });
});

describe("formatDayDate", () => {
  it("shows the Paris date, first letter only capitalized", () => {
    // Sunday 23:00 in Paris is 21:00 UTC: still Sunday.
    expect(formatDayDate(new Date("2026-10-18T21:00:00Z"))).toBe("Dim. 18 oct.");
  });
});
