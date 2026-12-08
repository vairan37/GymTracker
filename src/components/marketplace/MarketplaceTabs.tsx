"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

/** One tab per kind of shared content; shared workouts will get theirs. */
const TABS = [
  { href: "/marketplace", label: "Exercices" },
  { href: "/marketplace/mine", label: "Mes publications" },
];

function isActive(href: string, pathname: string) {
  const mine = pathname.startsWith("/marketplace/mine");
  return href === "/marketplace/mine" ? mine : !mine;
}

/** Exercices | Mes publications, at the top of the marketplace pages (same look as the stats tabs). */
export function MarketplaceTabs({ variant = "mobile" }: { variant?: "mobile" | "desktop" }) {
  const pathname = usePathname();
  if (variant === "desktop") {
    return (
      <nav aria-label="Sections du marketplace" className="flex gap-1.5">
        {TABS.map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={isActive(tab.href, pathname) ? "page" : undefined}
            className={clsx(
              "rounded-pill px-3.5 py-1.5 text-sm font-semibold transition-colors",
              isActive(tab.href, pathname) ? "bg-accent text-accent-foreground" : "bg-panel text-muted hover:text-foreground"
            )}
          >
            {tab.label}
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav aria-label="Sections du marketplace" className="flex flex-1 gap-1 rounded-btn bg-surface p-1">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={isActive(tab.href, pathname) ? "page" : undefined}
          className={clsx(
            "flex-1 truncate whitespace-nowrap rounded-sm px-1 py-2 text-center text-[13px] font-semibold transition-colors",
            isActive(tab.href, pathname) ? "bg-accent text-accent-foreground" : "text-muted"
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
