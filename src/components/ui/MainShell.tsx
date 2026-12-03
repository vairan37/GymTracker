"use client";

import { usePathname } from "next/navigation";
import clsx from "clsx";
import { isSideNavHidden } from "@/lib/nav";

/** The page area: room for the bottom nav on phones, for the side nav on desktop. */
export function MainShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <main
      className={clsx(
        "flex-1 pt-[env(safe-area-inset-top)] pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-8",
        !isSideNavHidden(pathname) && "lg:pl-56"
      )}
    >
      {children}
    </main>
  );
}
