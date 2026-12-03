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

export function StatsTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Sections des stats" className="flex gap-1 rounded-btn bg-surface p-1 lg:w-full lg:max-w-xl">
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
