"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { NAV_ITEMS, isNavActive, isNavHidden } from "@/lib/nav";
import { NAV_ICONS } from "./navIcons";

/** Desktop navigation (lg and up); the BottomNav takes over below. */
export function SideNav() {
  const pathname = usePathname();
  if (isNavHidden(pathname)) return null;

  return (
    <nav
      className="fixed inset-y-0 left-0 z-40 hidden w-56 flex-col border-r border-border bg-background px-3 py-6 lg:flex"
      aria-label="Navigation principale"
    >
      <span className="px-3 font-heading text-lg font-bold">GymTracker</span>
      <ul className="mt-6 flex flex-col gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = NAV_ICONS[item.icon];
          const active = isNavActive(item, pathname);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={clsx(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active ? "bg-accent-100 text-accent" : "text-muted hover:bg-surface hover:text-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
