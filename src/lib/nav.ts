/** The main navigation, shared by the bottom bar (mobile) and the side bar (desktop). */
export type NavItem = {
  href: string;
  label: string;
  icon: "home" | "workouts" | "exercises" | "stats" | "account";
  /** Active only on this exact path, not its sub-pages. */
  exact?: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Accueil", icon: "home", exact: true },
  { href: "/workouts", label: "Séances", icon: "workouts" },
  { href: "/exercises", label: "Exercices", icon: "exercises" },
  // Active on every /stats/* page.
  { href: "/stats", label: "Stats", icon: "stats" },
  { href: "/account", label: "Profil", icon: "account" },
];

const HIDDEN_ON = ["/login", "/signup", "/settings", "/privacy"];

export function isNavActive(item: NavItem, pathname: string): boolean {
  return item.exact ? pathname === item.href : pathname.startsWith(item.href);
}

/** Pages shown without any navigation (exact paths). */
export function isNavHidden(pathname: string): boolean {
  return HIDDEN_ON.includes(pathname);
}
