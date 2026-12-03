"use client";

import { usePathname } from "next/navigation";
import clsx from "clsx";
import { StatsLink } from "./StatsLink";

const TABS = [
  { href: "/stats", label: "Aperçu", exact: true },
  { href: "/stats/exercices", label: "Exercices" },
  { href: "/stats/muscles", label: "Muscles" },
  { href: "/stats/seances", label: "Séances" },
];

/** Desktop has no « Aperçu »: the home page plays that part, and /stats shows Exercices. */
const DESKTOP_TABS = TABS.slice(1);

export function StatsTabs({ variant = "mobile" }: { variant?: "mobile" | "desktop" }) {
  const pathname = usePathname();
  if (variant === "desktop") {
    return (
      <nav aria-label="Sections des stats" className="flex gap-1.5">
        {DESKTOP_TABS.map((tab) => {
          const active = pathname.startsWith(tab.href) || (tab.href === "/stats/exercices" && pathname === "/stats");
          return (
            <StatsLink
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "rounded-pill px-3.5 py-1.5 text-sm font-semibold transition-colors",
                active ? "bg-accent text-accent-foreground" : "bg-panel text-muted hover:text-foreground"
              )}
            >
              {tab.label}
            </StatsLink>
          );
        })}
      </nav>
    );
  }
  return (
    <nav aria-label="Sections des stats" className="flex gap-1 rounded-btn bg-surface p-1">
      {TABS.map((tab) => {
        const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
        return (
          <StatsLink
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "flex-1 rounded-sm py-2 text-center text-sm font-semibold transition-colors",
              active ? "bg-accent text-accent-foreground" : "text-muted"
            )}
          >
            {tab.label}
          </StatsLink>
        );
      })}
    </nav>
  );
}
