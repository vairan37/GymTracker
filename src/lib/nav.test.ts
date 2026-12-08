import { describe, expect, it } from "vitest";
import { NAV_ITEMS, SIDE_NAV, isNavActive, isNavHidden, isSideNavHidden } from "./nav";

const item = (href: string) => NAV_ITEMS.find((i) => i.href === href)!;

describe("NAV_ITEMS", () => {
  it("lists the five main sections in order", () => {
    expect(NAV_ITEMS.map((i) => i.label)).toEqual(["Accueil", "Séances", "Stats", "Marketplace", "Profil"]);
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
    expect(isNavActive(item("/marketplace"), "/marketplace/mine")).toBe(true);
    expect(isNavActive(item("/workouts"), "/marketplace")).toBe(false);
  });
});

describe("exercise library", () => {
  it("is reached from Séances, which stays active on it", () => {
    expect(isNavActive(item("/workouts"), "/exercises")).toBe(true);
    expect(isNavActive(item("/workouts"), "/exercises/abc/edit")).toBe(true);
    expect(isNavActive(item("/marketplace"), "/exercises")).toBe(false);
  });
});

describe("isNavHidden", () => {
  it("hides the nav on auth, settings and privacy pages", () => {
    expect(isNavHidden("/login")).toBe(true);
    expect(isNavHidden("/settings")).toBe(true);
    expect(isNavHidden("/signup")).toBe(true);
    expect(isNavHidden("/privacy")).toBe(true);
  });

  it("keeps the nav elsewhere, including settings sub-pages", () => {
    expect(isNavHidden("/settings/changelog")).toBe(false);
    expect(isNavHidden("/")).toBe(false);
  });
});

describe("SIDE_NAV", () => {
  it("puts Profil and Réglages at the bottom", () => {
    expect(SIDE_NAV.main.map((i) => i.label)).toEqual(["Accueil", "Séances", "Stats", "Marketplace"]);
    expect(SIDE_NAV.bottom.map((i) => i.label)).toEqual(["Profil", "Réglages"]);
  });
});

describe("isSideNavHidden", () => {
  it("shows the side nav on settings, unlike the mobile nav", () => {
    expect(isSideNavHidden("/settings")).toBe(false);
    expect(isNavHidden("/settings")).toBe(true);
  });

  it("hides it on auth and privacy pages", () => {
    for (const p of ["/login", "/signup", "/privacy"]) expect(isSideNavHidden(p)).toBe(true);
  });
});
