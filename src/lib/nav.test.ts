import { describe, expect, it } from "vitest";
import { NAV_ITEMS, isNavActive, isNavHidden } from "./nav";

const item = (href: string) => NAV_ITEMS.find((i) => i.href === href)!;

describe("NAV_ITEMS", () => {
  it("lists the five main sections in order", () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual(["Accueil", "Séances", "Exercices", "Stats", "Profil"]);
  });
});

describe("isNavActive", () => {
  it("matches home only on the exact path", () => {
    expect(isNavActive(item("/"), "/")).toBe(true);
    expect(isNavActive(item("/"), "/workouts")).toBe(false);
  });

  it("matches the other sections by prefix", () => {
    expect(isNavActive(item("/stats"), "/stats/exercices/abc")).toBe(true);
    expect(isNavActive(item("/workouts"), "/stats")).toBe(false);
  });
});

describe("isNavHidden", () => {
  it("hides the nav on auth, settings and privacy pages", () => {
    expect(isNavHidden("/login")).toBe(true);
    expect(isNavHidden("/settings")).toBe(true);
  });

  it("keeps the nav elsewhere, including settings sub-pages", () => {
    expect(isNavHidden("/settings/changelog")).toBe(false);
    expect(isNavHidden("/")).toBe(false);
  });
});
