"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { SIDE_NAV, isNavActive, isSideNavHidden, type NavItem } from "@/lib/nav";
import { NAV_ICONS } from "./navIcons";
import { useSession } from "next-auth/react";
import { Inbox } from "lucide-react";
import { FeedbackLink } from "@/components/feedback/FeedbackLink";

/** Desktop navigation (lg and up): a floating panel; the BottomNav takes over below. */
export function SideNav() {
  const pathname = usePathname();
  const { data: session } = useSession();
  if (isSideNavHidden(pathname)) return null;

  return (
    <nav
      className="fixed top-4 bottom-4 left-4 z-40 hidden w-56 flex-col rounded-[18px] bg-panel px-3.5 py-5 lg:flex"
      aria-label="Navigation principale"
    >
      <Link href="/" className="flex items-center gap-2.5 px-2 font-heading text-base font-extrabold">
        <span aria-hidden className="flex h-[30px] w-[30px] items-center justify-center rounded-[9px] bg-accent text-sm text-accent-foreground">
          G
        </span>
        GymTracker
      </Link>
      <NavList items={SIDE_NAV.main} pathname={pathname} className="mt-7" />
      <div className="mt-auto flex flex-col gap-1">
        {session?.user?.isAdmin && (
          <Link
            href="/admin/demandes"
            aria-current={pathname.startsWith("/admin") ? "page" : undefined}
            className={clsx(
              "flex items-center gap-3 rounded-xl px-3 py-2 text-xs transition-colors",
              pathname.startsWith("/admin") ? "text-accent" : "text-muted hover:text-foreground"
            )}
          >
            <Inbox className="h-4 w-4" aria-hidden />
            Demandes
          </Link>
        )}
        <FeedbackLink variant="side" />
      </div>
      <NavList items={SIDE_NAV.bottom} pathname={pathname} className="mt-2" />
    </nav>
  );
}

function NavList({ items, pathname, className }: { items: NavItem[]; pathname: string; className: string }) {
  return (
    <ul className={clsx("flex flex-col gap-1", className)}>
      {items.map((item) => {
        const Icon = NAV_ICONS[item.icon];
        const active = isNavActive(item, pathname);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={clsx(
                "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                active ? "bg-surface text-accent" : "text-muted hover:text-foreground"
              )}
            >
              <Icon className="h-[18px] w-[18px]" />
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
