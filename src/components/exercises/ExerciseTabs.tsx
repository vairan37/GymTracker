"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";

const TABS = [
  { href: "/exercises", label: "Bibliothèque" },
  { href: "/exercises/marketplace", label: "Marketplace" },
];

function isActive(href: string, pathname: string) {
  const marketplace = pathname.startsWith("/exercises/marketplace");
  return href === "/exercises/marketplace" ? marketplace : !marketplace;
}

/** Bibliothèque | Marketplace, at the top of the exercises pages (same look as the stats tabs). */
export function ExerciseTabs({ variant = "mobile" }: { variant?: "mobile" | "desktop" }) {
  const pathname = usePathname();
  if (variant === "desktop") {
    return (
      <nav aria-label="Sections des exercices" className="flex gap-1.5">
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
    <nav aria-label="Sections des exercices" className="flex flex-1 gap-1 rounded-btn bg-surface p-1">
      {TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={isActive(tab.href, pathname) ? "page" : undefined}
          className={clsx(
            "flex-1 rounded-sm py-2 text-center text-sm font-semibold transition-colors",
            isActive(tab.href, pathname) ? "bg-accent text-accent-foreground" : "text-muted"
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
