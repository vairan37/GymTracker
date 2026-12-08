/** The main navigation, shared by the bottom bar (mobile) and the side bar (desktop). */
export type NavItem = {
  href: string;
  label: string;
  /** Shorter label for the phone's bottom bar, when `label` does not fit a sixth of it. */
  shortLabel?: string;
  icon: "home" | "workouts" | "exercises" | "marketplace" | "stats" | "account" | "settings";
  /** Active only on this exact path, not its sub-pages. */
  exact?: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Accueil", icon: "home", exact: true },
  { href: "/workouts", label: "Séances", icon: "workouts" },
  { href: "/exercises", label: "Exercices", icon: "exercises" },
  { href: "/marketplace", label: "Marketplace", shortLabel: "Market", icon: "marketplace" },
  // Active on every /stats/* page.
  { href: "/stats", label: "Stats", icon: "stats" },
  { href: "/account", label: "Profil", icon: "account" },
];

/** Desktop side panel: sections on top, Profil and Réglages at the bottom. */
export const SIDE_NAV: { main: NavItem[]; bottom: NavItem[] } = {
  main: NAV_ITEMS.filter((i) => i.icon !== "account"),
  bottom: [
    NAV_ITEMS.find((i) => i.icon === "account")!,
    { href: "/settings", label: "Réglages", icon: "settings" },
  ],
};

const HIDDEN_ON = ["/login", "/signup", "/settings", "/privacy"];
// Réglages has no mobile nav (it opens from Profil) but is a side-panel entry on desktop.
const SIDE_HIDDEN_ON = ["/login", "/signup", "/privacy"];

export function isNavActive(item: NavItem, pathname: string): boolean {
  return item.exact ? pathname === item.href : pathname.startsWith(item.href);
}

/** Pages shown without any navigation (exact paths). */
export function isNavHidden(pathname: string): boolean {
  return HIDDEN_ON.includes(pathname);
}

/** Pages shown without the desktop side panel (exact paths). */
export function isSideNavHidden(pathname: string): boolean {
  return SIDE_HIDDEN_ON.includes(pathname);
}
