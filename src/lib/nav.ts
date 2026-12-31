/** The main navigation, shared by the bottom bar (mobile) and the side bar (desktop). */
export type NavItem = {
  href: string;
  label: string;
  /** Shorter label for the phone's bottom bar, when `label` does not fit its slot. */
  shortLabel?: string;
  icon: "home" | "workouts" | "marketplace" | "stats" | "account" | "settings";
  /** Active only on this exact path, not its sub-pages. */
  exact?: boolean;
  /** Other sections reached from this one, where it stays active. */
  also?: string[];
};

export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Accueil", icon: "home", exact: true },
  // The exercise library opens from the Séances page menu.
  { href: "/workouts", label: "Séances", icon: "workouts", also: ["/exercises"] },
  // Active on every /stats/* page.
  { href: "/stats", label: "Stats", icon: "stats" },
  { href: "/marketplace", label: "Marketplace", shortLabel: "Market", icon: "marketplace" },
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

const HIDDEN_ON = ["/login", "/signup", "/settings", "/privacy", "/verify-email", "/confirm-email", "/forgot-password", "/reset-password"];
// Réglages has no mobile nav (it opens from Profil) but is a side-panel entry on desktop.
const SIDE_HIDDEN_ON = ["/login", "/signup", "/privacy", "/verify-email", "/confirm-email", "/forgot-password", "/reset-password"];

export function isNavActive(item: NavItem, pathname: string): boolean {
  if (item.exact) return pathname === item.href;
  return [item.href, ...(item.also ?? [])].some((href) => pathname.startsWith(href));
}

/** Pages shown without any navigation (exact paths). */
export function isNavHidden(pathname: string): boolean {
  return HIDDEN_ON.includes(pathname);
}

/** Pages shown without the desktop side panel (exact paths). */
export function isSideNavHidden(pathname: string): boolean {
  return SIDE_HIDDEN_ON.includes(pathname);
}
