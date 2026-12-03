"use client";

import { useIsDesktop } from "@/lib/useIsDesktop";

/**
 * Renders `desktop` on wide windows and `mobile` below, so a page computes
 * only the layout it shows. The server and the first render use `mobile`.
 */
export function DesktopSwitch({ mobile, desktop }: { mobile: React.ReactNode; desktop: React.ReactNode }) {
  return <>{useIsDesktop() ? desktop : mobile}</>;
}
