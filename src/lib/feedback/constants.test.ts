import { afterEach, describe, expect, it, vi } from "vitest";
import { FEEDBACK_CATEGORIES, FEEDBACK_PAGES, feedbackSlugFromPath, userStorySkeleton } from "./constants";
import { feedbackCreateSchema, feedbackFiltersSchema } from "./schema";
import { isAdminEmail, isAdminEmailVariant } from "@/lib/admin";

describe("feedbackSlugFromPath", () => {
  it.each([
    ["/", "home"],
    ["/workouts", "workouts"],
    ["/workouts/new", "workout-new"],
    ["/workouts/simulation", "workout-simulation"],
    ["/workouts/abc123", "workout-detail"],
    ["/workouts/abc123/active", "active-session"],
    ["/exercises", "exercises"],
    ["/exercises/new", "exercise-new"],
    ["/exercises/0652/edit", "exercise-new"],
    ["/exercises/0652", "exercise-detail"],
    ["/stats", "stats"],
    ["/stats/seances", "stats-sessions"],
    ["/stats/exercices/0652", "stats-exercises"],
    ["/stats/muscles/pecs", "stats-muscles"],
    ["/marketplace", "marketplace"],
    ["/marketplace/xyz", "marketplace"],
    ["/marketplace/mine", "marketplace-mine"],
    ["/account", "account"],
    ["/settings", "settings"],
    ["/settings/changelog", "changelog"],
    ["/feedback", "general"],
    ["/admin/demandes", "general"],
  ])("%s → %s", (path, slug) => {
    expect(feedbackSlugFromPath(path)).toBe(slug);
  });

  it("has unique slugs", () => {
    for (const list of [FEEDBACK_PAGES, FEEDBACK_CATEGORIES]) {
      const slugs = list.map((e) => e.slug);
      expect(new Set(slugs).size).toBe(slugs.length);
    }
  });
});

describe("feedbackCreateSchema", () => {
  const valid = { page: "stats", category: "bug", title: " Graphique vide ", description: "Rien ne s'affiche." };

  it("accepts known slugs and trims the text", () => {
    expect(feedbackCreateSchema.parse(valid).title).toBe("Graphique vide");
  });

  it.each([
    { page: "api-sync" },
    { category: "spam" },
    { title: "   " },
    { title: "x".repeat(101) },
    { description: "x".repeat(2001) },
  ])("refuses %o", (patch) => {
    expect(feedbackCreateSchema.safeParse({ ...valid, ...patch }).success).toBe(false);
  });
});

describe("feedbackFiltersSchema", () => {
  it("defaults to pending and drops unknown values", () => {
    expect(feedbackFiltersSchema.parse({ status: "nope", page: "x", category: "bug" })).toEqual({
      status: "pending",
      page: undefined,
      category: "bug",
    });
  });
});

describe("admin emails", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("matches ADMIN_EMAILS exactly, case included", () => {
    vi.stubEnv("ADMIN_EMAILS", " admin@x.com , other@y.fr");
    expect(isAdminEmail("admin@x.com")).toBe(true);
    expect(isAdminEmail("other@y.fr")).toBe(true);
    expect(isAdminEmail("Admin@x.com")).toBe(false);
    expect(isAdminEmail("someone@x.com")).toBe(false);
    expect(isAdminEmail(null)).toBe(false);
  });

  it("flags every case variant for signup", () => {
    vi.stubEnv("ADMIN_EMAILS", "admin@x.com");
    expect(isAdminEmailVariant("ADMIN@X.COM")).toBe(true);
    expect(isAdminEmailVariant("admin2@x.com")).toBe(false);
  });

  it("has no admin when the variable is empty", () => {
    vi.stubEnv("ADMIN_EMAILS", "");
    expect(isAdminEmail("")).toBe(false);
    expect(isAdminEmailVariant("")).toBe(false);
  });
});

describe("userStorySkeleton", () => {
  it("lowers the title's first letter after « je veux »", () => {
    expect(userStorySkeleton("Trier les séances")).toBe("En tant que [utilisateur], je veux trier les séances afin de [...]");
  });
});
