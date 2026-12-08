import { describe, expect, it } from "vitest";
import { createCta, elapsedMinutes, MAX_SUGGESTED, enterLogsSet, hideIslandOnDesk, progressionBars, restCardState } from "./deskSession";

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

describe("Entrée valide la série", () => {
  const key = { key: "Enter", repeat: false, shiftKey: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false };
  const body = { tagName: "BODY", type: "", isContentEditable: false, interactive: false };
  it("sur le fond de la page", () => {
    expect(enterLogsSet(key, body)).toBe(true);
  });
  it("pas sur un bouton, un lien ou un menu ciblé", () => {
    expect(enterLogsSet(key, { ...body, tagName: "BUTTON", interactive: true })).toBe(false);
  });
  it("pas dans un champ texte ou une zone de note", () => {
    expect(enterLogsSet(key, { ...body, tagName: "INPUT", type: "text" })).toBe(false);
    expect(enterLogsSet(key, { ...body, tagName: "TEXTAREA" })).toBe(false);
    expect(enterLogsSet(key, { ...body, isContentEditable: true })).toBe(false);
  });
  it("pas en répétition, avec un modificateur ou pendant une composition", () => {
    expect(enterLogsSet({ ...key, repeat: true }, body)).toBe(false);
    expect(enterLogsSet({ ...key, shiftKey: true }, body)).toBe(false);
    expect(enterLogsSet({ ...key, isComposing: true }, body)).toBe(false);
  });
  it("une autre touche ne fait rien", () => {
    expect(enterLogsSet({ ...key, key: "a" }, body)).toBe(false);
  });
});

describe("bouton Créer", () => {
  it("sans exercice coché : crée la séance vide", () => {
    expect(createCta({ checkedCount: 0, name: "Push B" })).toEqual({ label: "Créer la séance", disabled: false });
  });
  it("avec des exercices : leur nombre", () => {
    expect(createCta({ checkedCount: 1, name: "x" }).label).toBe("Créer avec 1 exercice");
    expect(createCta({ checkedCount: 6, name: "x" }).label).toBe("Créer avec 6 exercices");
  });
  it("nom vide : désactivé", () => {
    expect(createCta({ checkedCount: 3, name: "  " }).disabled).toBe(true);
  });
  it("au-delà de 50 : désactivé et dit pourquoi", () => {
    expect(MAX_SUGGESTED).toBe(50);
    expect(createCta({ checkedCount: 51, name: "x" })).toEqual({ label: "50 exercices au plus", disabled: true });
    expect(createCta({ checkedCount: 50, name: "x" }).disabled).toBe(false);
  });
});
