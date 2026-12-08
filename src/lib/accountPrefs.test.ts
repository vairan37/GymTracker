import { describe, expect, it } from "vitest";
import { prefsPatchSchema } from "./accountPrefs";

describe("prefsPatchSchema", () => {
  it("takes a height in whole centimetres, or null to clear it", () => {
    expect(prefsPatchSchema.parse({ heightCm: 178 })).toEqual({ heightCm: 178 });
    expect(prefsPatchSchema.parse({ heightCm: null })).toEqual({ heightCm: null });
  });

  it("refuses a height out of 100–250 cm or not whole", () => {
    for (const heightCm of [99, 251, 175.5, "180"]) {
      expect(prefsPatchSchema.safeParse({ heightCm }).success).toBe(false);
    }
  });

  it("still checks the other preferences", () => {
    expect(prefsPatchSchema.safeParse({ weeklyGoal: 8 }).success).toBe(false);
    expect(prefsPatchSchema.parse({ bodyWeightKg: 72.5 })).toEqual({ bodyWeightKg: 72.5 });
  });
});
