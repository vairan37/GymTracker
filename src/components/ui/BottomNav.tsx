"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { Dumbbell, ChartNoAxesCombined, BookOpen, User } from "lucide-react";

const items = [
  { href: "/exercises", label: "Exercices", icon: <BookOpen className="h-5 w-5" /> },
  { href: "/workouts", label: "Séances", icon: <Dumbbell className="h-5 w-5" /> },
  { href: "/history", label: "Historique", icon: <ChartNoAxesCombined className="h-5 w-5"/> },
  { href: "/account", label: "Compte", icon: <User className="h-5 w-5" /> },
];

const authPages = ["/login", "/signup"];

export function BottomNav() {
  const pathname = usePathname();
  if (authPages.includes(pathname)) return null;

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-surface/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
      aria-label="Navigation principale"
    >
      <ul className="mx-auto flex max-w-lg">
        {items.map((item) => {
          const active = pathname.startsWith(item.href);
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
