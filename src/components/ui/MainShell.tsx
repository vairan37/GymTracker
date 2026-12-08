"use client";

import { usePathname } from "next/navigation";
import clsx from "clsx";
import { isSideNavHidden } from "@/lib/nav";
import { SyncIndicator } from "@/components/system/SyncIndicator";

/** The page area: room for the bottom nav on phones, for the side nav on desktop. */
export function MainShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <main
      className={clsx(
        "flex-1 pt-[env(safe-area-inset-top)] pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-8",
        // Room for the floating side panel: its width (w-56) plus a 1rem gap on each side.
        !isSideNavHidden(pathname) && "lg:pl-[calc(14rem+2rem)] lg:pr-4 lg:pt-4 lg:pb-4"
      )}
    >
      <SyncIndicator />
      {children}
    </main>
  );
}
