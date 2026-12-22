/**
 * What a feature request can target: shared by the /feedback form, the admin
 * page and the Notion ticket (which gets the French labels).
 */

type FeedbackPage = {
  slug: string;
  label: string;
  /** The app paths this entry covers; the contextual link picks the first match. */
  match?: RegExp;
};

export const FEEDBACK_PAGES = [
  { slug: "general", label: "Général / toute l'app" },
  { slug: "home", label: "Accueil", match: /^\/$/ },
  { slug: "workouts", label: "Séances", match: /^\/workouts\/?$/ },
  { slug: "workout-new", label: "Nouvelle séance", match: /^\/workouts\/new\/?$/ },
  { slug: "workout-simulation", label: "Simulation de séance", match: /^\/workouts\/simulation\/?$/ },
  { slug: "active-session", label: "Séance en cours", match: /^\/workouts\/[^/]+\/active\/?$/ },
  { slug: "workout-detail", label: "Détail d'une séance", match: /^\/workouts\/[^/]+\/?$/ },
  { slug: "exercises", label: "Bibliothèque d'exercices", match: /^\/exercises\/?$/ },
  { slug: "exercise-new", label: "Création d'exercice", match: /^\/exercises\/(new|[^/]+\/edit)\/?$/ },
  { slug: "exercise-detail", label: "Fiche exercice", match: /^\/exercises\/[^/]+\/?$/ },
  { slug: "stats", label: "Stats", match: /^\/stats\/?$/ },
  { slug: "stats-sessions", label: "Stats : séances", match: /^\/stats\/seances(\/|$)/ },
  { slug: "stats-exercises", label: "Stats : exercices", match: /^\/stats\/exercices(\/|$)/ },
  { slug: "stats-muscles", label: "Stats : muscles", match: /^\/stats\/muscles(\/|$)/ },
  { slug: "marketplace", label: "Marketplace", match: /^\/marketplace(\/(?!mine)[^/]+)?\/?$/ },
  { slug: "marketplace-mine", label: "Mes publications", match: /^\/marketplace\/mine\/?$/ },
  { slug: "account", label: "Profil", match: /^\/account\/?$/ },
  { slug: "settings", label: "Réglages", match: /^\/settings\/?$/ },
  { slug: "changelog", label: "Nouveautés", match: /^\/settings\/changelog\/?$/ },
] as const satisfies readonly FeedbackPage[];

export const FEEDBACK_CATEGORIES = [
  { slug: "feature", label: "Nouvelle fonctionnalité" },
  { slug: "improvement", label: "Amélioration" },
  { slug: "bug", label: "Bug" },
  { slug: "ux", label: "Design / ergonomie" },
  { slug: "performance", label: "Performance" },
  { slug: "other", label: "Autre" },
] as const;

export type FeedbackPageSlug = (typeof FEEDBACK_PAGES)[number]["slug"];
export type FeedbackCategorySlug = (typeof FEEDBACK_CATEGORIES)[number]["slug"];

export const FEEDBACK_STATUSES = ["pending", "accepted", "rejected"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  pending: "En attente",
  accepted: "Acceptées",
  rejected: "Refusées",
};

export const TITLE_MAX = 100;
export const DESCRIPTION_MAX = 2000;
/** A Notion rich text block holds at most 2000 characters. */
export const USER_STORY_MAX = 2000;
/** Requests one user can send in a rolling 24 hours. */
export const DAILY_LIMIT = 5;

const PAGE_SLUGS: ReadonlySet<string> = new Set(FEEDBACK_PAGES.map((p) => p.slug));
const CATEGORY_SLUGS: ReadonlySet<string> = new Set(FEEDBACK_CATEGORIES.map((c) => c.slug));

export function isFeedbackPageSlug(value: unknown): value is FeedbackPageSlug {
  return typeof value === "string" && PAGE_SLUGS.has(value);
}

export function isFeedbackCategorySlug(value: unknown): value is FeedbackCategorySlug {
  return typeof value === "string" && CATEGORY_SLUGS.has(value);
}

export function feedbackPageLabel(slug: string): string {
  return FEEDBACK_PAGES.find((p) => p.slug === slug)?.label ?? slug;
}

export function feedbackCategoryLabel(slug: string): string {
  return FEEDBACK_CATEGORIES.find((c) => c.slug === slug)?.label ?? slug;
}

/** The page a path belongs to, for the contextual link; "general" when none matches. */
export function feedbackSlugFromPath(pathname: string): FeedbackPageSlug {
  for (const page of FEEDBACK_PAGES) {
    if ("match" in page && page.match.test(pathname)) return page.slug;
  }
  return "general";
}

/** The skeleton the admin starts from when rewording a request. */
export function userStorySkeleton(title: string): string {
  const want = title.charAt(0).toLocaleLowerCase("fr") + title.slice(1);
  return `En tant que [utilisateur], je veux ${want} afin de [...]`;
}
