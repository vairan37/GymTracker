import { describe, expect, it } from "vitest";
import pkg from "../../package.json";
import {
  CHANGELOG,
  CURRENT_VERSION,
  compareVersions,
  entriesSince,
  parseVersion,
  shouldAnnounce,
} from "./changelog";

describe("changelog", () => {
  it("package.json a ses notes, et le changelog a au plus une version d'avance", () => {
    // Avance d'une version : notes écrites sur dev, pas encore publiées par
    // `npm run release` (qui passe alors package.json à cette version).
    expect(CHANGELOG.some((e) => e.version === pkg.version)).toBe(true);
    const ahead = CHANGELOG.findIndex((e) => e.version === pkg.version);
    expect(ahead).toBeLessThanOrEqual(1);
    expect(compareVersions(CURRENT_VERSION, pkg.version)).toBeGreaterThanOrEqual(0);
  });

  it("chaque entrée a une version valide, triée de la plus récente à la plus ancienne", () => {
    for (const e of CHANGELOG) {
      expect(parseVersion(e.version)).not.toBeNull();
      expect(e.changes.length).toBeGreaterThan(0);
    }
    for (let i = 1; i < CHANGELOG.length; i++) {
      expect(compareVersions(CHANGELOG[i - 1].version, CHANGELOG[i].version)).toBeGreaterThan(0);
    }
  });

  it("garde l'historique complet, jusqu'à la première version", () => {
    // Une nouvelle version s'ajoute en tête : les versions publiées restent.
    const versions = CHANGELOG.map((e) => e.version);
    expect(versions).toContain("1.1.0");
    expect(versions.at(-1)).toBe("1.0.0");
  });

  it("compare les versions numériquement", () => {
    expect(compareVersions("1.10.0", "1.9.0")).toBeGreaterThan(0);
    expect(compareVersions("v1.0.1", "1.0.1")).toBe(0);
    expect(compareVersions("1.0.0", "2.0.0")).toBeLessThan(0);
  });

  it("annonce une mineure ou une majeure, pas un correctif", () => {
    expect(shouldAnnounce("1.0.0", "1.1.0")).toBe(true);
    expect(shouldAnnounce("1.4.2", "2.0.0")).toBe(true);
    expect(shouldAnnounce("1.0.0", "1.0.1")).toBe(false);
    expect(shouldAnnounce("1.1.0", "1.1.0")).toBe(false);
    expect(shouldAnnounce("1.2.0", "1.1.0")).toBe(false);
  });

  it("n'annonce rien sans version vue ou avec une valeur illisible", () => {
    expect(shouldAnnounce(null, "1.1.0")).toBe(false);
    expect(shouldAnnounce("n'importe quoi", "1.1.0")).toBe(false);
  });

  it("liste les entrées postérieures à la dernière vue, correctifs compris", () => {
    const log = [
      { version: "1.1.1", date: "", changes: ["a"] },
      { version: "1.1.0", date: "", changes: ["b"] },
      { version: "1.0.1", date: "", changes: ["c"] },
      { version: "1.0.0", date: "", changes: ["d"] },
    ];
    expect(entriesSince("1.0.0", log).map((e) => e.version)).toEqual(["1.1.1", "1.1.0", "1.0.1"]);
  });
});
