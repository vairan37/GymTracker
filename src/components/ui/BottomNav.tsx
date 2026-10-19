"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { Home, Dumbbell, ChartNoAxesCombined, BookOpen, User } from "lucide-react";

const items = [
  { href: "/", label: "Accueil", icon: <Home className="h-5 w-5" />, exact: true },
  { href: "/workouts", label: "Séances", icon: <Dumbbell className="h-5 w-5" /> },
  { href: "/exercises", label: "Exercices", icon: <BookOpen className="h-5 w-5" /> },
  // Active on every /stats/* page (prefix match below).
  { href: "/stats", label: "Stats", icon: <ChartNoAxesCombined className="h-5 w-5" /> },
  { href: "/account", label: "Profil", icon: <User className="h-5 w-5" /> },
];

const hiddenOn = ["/login", "/signup", "/settings", "/privacy"];

export function BottomNav() {
  const pathname = usePathname();
  if (hiddenOn.includes(pathname)) return null;

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-background/95 backdrop-blur pb-[env(safe-area-inset-bottom)] [view-transition-name:bottom-nav]"
      aria-label="Navigation principale"
    >
      <ul className="mx-auto flex max-w-lg">
        {items.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          return (
            <li key={item.href} className="flex-1">
              <Link
                href={item.href}
                className={clsx(
                  "flex flex-col items-center gap-0.5 py-2.5 text-xs font-medium transition-colors",
                  active ? "text-accent" : "text-muted"
                )}
              >
                <span className="text-xl leading-none">{item.icon}</span>
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
