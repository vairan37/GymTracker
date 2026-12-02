import { describe, expect, it } from "vitest";
import { quickStats } from "./aggregate";

describe("stats rapides de l'exo en séance", () => {
  it("rien sans historique", () => {
    expect(quickStats([])).toEqual({ pr: null, oneRepMax: null, average: null });
  });

  it("PR et 1RM sur tout l'historique, moyenne des charges max sur les 5 dernières séances", () => {
    const s = [100, 60, 70, 80, 90, 100].map((load) => ({ load, oneRepMax: load * 1.2 }));
    expect(quickStats(s)).toEqual({ pr: 100, oneRepMax: 120, average: 80 });
  });

  it("ignore les séances sans charge", () => {
    const s = [
      { load: 50, oneRepMax: null },
      { load: null, oneRepMax: null },
      { load: 70, oneRepMax: 80 },
    ];
    expect(quickStats(s)).toEqual({ pr: 70, oneRepMax: 80, average: 60 });
  });
});
