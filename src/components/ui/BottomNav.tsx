"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { NAV_ITEMS, isNavActive, isNavHidden } from "@/lib/nav";
import { NAV_ICONS } from "./navIcons";

export function BottomNav() {
  const pathname = usePathname();
  if (isNavHidden(pathname)) return null;

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-background/95 backdrop-blur pb-[env(safe-area-inset-bottom)] [view-transition-name:bottom-nav] lg:hidden"
      aria-label="Navigation principale"
    >
      <ul className="mx-auto flex max-w-lg">
        {NAV_ITEMS.map((item) => {
          const Icon = NAV_ICONS[item.icon];
          const active = isNavActive(item, pathname);
          return (
            <li key={item.href} className="min-w-0 flex-1 basis-0">
              <Link
                href={item.href}
                className={clsx(
                  "flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium transition-colors",
                  active ? "text-accent" : "text-muted"
                )}
              >
                <span className="text-xl leading-none"><Icon className="h-5 w-5" /></span>
                <span className="max-w-full truncate">{item.shortLabel ?? item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
