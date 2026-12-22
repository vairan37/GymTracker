"use client";

import { usePathname } from "next/navigation";
import clsx from "clsx";
import { isSideNavHidden } from "@/lib/nav";
import { SyncIndicator } from "@/components/system/SyncIndicator";
import { useIslandRoom } from "@/components/session/RestIsland";
import { FeedbackLink } from "@/components/feedback/FeedbackLink";

/** The page area: room for the bottom nav on phones, for the side nav on desktop. */
export function MainShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // The island up (rest, or a session in progress) sits over the top of the
  // page: --island-room pushes the page, and its sticky bars, below it.
  const islandRoom = useIslandRoom();
  return (
    <main
      style={{ "--island-room": islandRoom ? "2.75rem" : "0px" } as React.CSSProperties}
      className={clsx(
        "flex-1 pt-[calc(env(safe-area-inset-top)+var(--island-room))] pb-[calc(5rem+env(safe-area-inset-bottom))] transition-[padding-top] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] lg:pb-8",
        // Room for the floating side panel: its width (w-56) plus a 1rem gap on each side.
        !isSideNavHidden(pathname) && "lg:pl-[calc(14rem+2rem)] lg:pr-4 lg:pt-[calc(1rem+var(--island-room))] lg:pb-4"
      )}
    >
      <SyncIndicator />
      {children}
      <FeedbackLink variant="footer" />
    </main>
  );
}
