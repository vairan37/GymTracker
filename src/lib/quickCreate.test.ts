import { describe, expect, it } from "vitest";
import { quickCreateDefaults } from "./quickCreate";

describe("quickCreateDefaults", () => {
  it("names the exercise after the search, trimmed", () => {
    expect(quickCreateDefaults("  pendulum squat ", { zones: [], equipment: [] }).name).toBe("pendulum squat");
  });

  it("takes the muscle group of a one-group zone, never guesses in Bras or Jambes", () => {
    expect(quickCreateDefaults("", { zones: ["pecs"], equipment: [] }).muscleGroup).toBe("pectoraux");
    expect(quickCreateDefaults("", { zones: ["bras"], equipment: [] }).muscleGroup).toBeNull();
    expect(quickCreateDefaults("", { zones: ["pecs", "dos"], equipment: [] }).muscleGroup).toBeNull();
  });

  it("takes the equipment only when one is filtered", () => {
    expect(quickCreateDefaults("", { zones: [], equipment: ["machine"] }).equipment).toBe("machine");
    expect(quickCreateDefaults("", { zones: [], equipment: ["machine", "poulie"] }).equipment).toBeNull();
  });
});
