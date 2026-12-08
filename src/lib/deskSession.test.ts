import { describe, expect, it } from "vitest";
import { createCta, elapsedMinutes, hideIslandOnDesk, progressionBars, restCardState } from "./deskSession";

describe("durée de la séance", () => {
  it("rien avant la première série", () => {
    expect(elapsedMinutes([], 0)).toBeNull();
  });
  it("minutes depuis la plus ancienne série", () => {
    expect(
      elapsedMinutes(["2026-12-08T10:05:00Z", "2026-12-08T10:00:00Z"], Date.parse("2026-12-08T10:32:30Z"))
    ).toBe(32);
  });
});

describe("barres de progression", () => {
  it("ignore les séances sans 1RM, étale entre le minimum et le maximum", () => {
    expect(
      progressionBars([
        { load: 50, oneRepMax: null },
        { load: 50, oneRepMax: 60 },
        { load: 55, oneRepMax: 30 },
        { load: 55, oneRepMax: 45 },
      ])
    ).toEqual([1, 0.15, 0.575]);
  });
  it("toutes égales : pleine hauteur", () => {
    expect(progressionBars([{ load: 1, oneRepMax: 50 }, { load: 1, oneRepMax: 50 }])).toEqual([1, 1]);
  });
  it("garde les n dernières", () => {
    const h = Array.from({ length: 10 }, (_, i) => ({ load: i, oneRepMax: i + 1 }));
    expect(progressionBars(h, 8)).toHaveLength(8);
    expect(progressionBars(h, 8).at(-1)).toBe(1);
  });
  it("vide sans données", () => {
    expect(progressionBars([])).toEqual([]);
  });
});

describe("île masquée sur PC", () => {
  const page = "/workouts/a/active";
  it("jamais sur téléphone", () => {
    expect(hideIslandOnDesk({ isDesktop: false, pathname: page, timerHref: page })).toBe(false);
  });
  it("sur la page de la séance qui a lancé le repos", () => {
    expect(hideIslandOnDesk({ isDesktop: true, pathname: page, timerHref: page })).toBe(true);
  });
  it("sur la page qui publie les perles", () => {
    expect(hideIslandOnDesk({ isDesktop: true, pathname: page, sessionHref: page })).toBe(true);
  });
  it("visible si le repos vient d'une autre séance", () => {
    expect(hideIslandOnDesk({ isDesktop: true, pathname: page, timerHref: "/workouts/b/active" })).toBe(false);
  });
  it("visible ailleurs", () => {
    expect(hideIslandOnDesk({ isDesktop: true, pathname: "/stats", timerHref: page })).toBe(false);
  });
});

describe("carte Repos", () => {
  it("désactivé à 0", () => {
    expect(restCardState(null, 0, 0)).toEqual({ kind: "off" });
  });
  it("au repos : la durée réglée", () => {
    expect(restCardState(null, 90, 0)).toEqual({ kind: "idle", label: "1:30" });
  });
  it("en cours : le temps restant", () => {
    expect(restCardState({ endAt: 56_000, duration: 90_000 }, 90, 0)).toMatchObject({
      kind: "running",
      label: "0:56",
    });
  });
});

describe("bouton Créer", () => {
  it("par muscles : nombre d'exercices", () => {
    expect(createCta("muscles", { checkedCount: 6, templateName: null, name: "Push B" })).toEqual({
      label: "Créer avec 6 exercices",
      disabled: false,
    });
    expect(createCta("muscles", { checkedCount: 1, templateName: null, name: "x" }).label).toBe(
      "Créer avec 1 exercice"
    );
    expect(createCta("muscles", { checkedCount: 0, templateName: null, name: "x" }).disabled).toBe(true);
  });
  it("par exercices", () => {
    expect(createCta("exercises", { checkedCount: 0, templateName: null, name: "x" })).toEqual({
      label: "Créer et ajouter des exercices",
      disabled: false,
    });
  });
  it("depuis une séance type", () => {
    expect(createCta("template", { checkedCount: 0, templateName: "Push", name: "x" }).label).toBe(
      "Créer depuis Push"
    );
    expect(createCta("template", { checkedCount: 0, templateName: null, name: "x" }).disabled).toBe(true);
  });
  it("nom vide : désactivé", () => {
    expect(createCta("exercises", { checkedCount: 0, templateName: null, name: "  " }).disabled).toBe(true);
  });
});
