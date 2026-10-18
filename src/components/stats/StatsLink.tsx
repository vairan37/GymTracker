"use client";

import Link from "next/link";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import { usePeriod, withPeriod } from "./usePeriod";

type StatsLinkProps = {
  href: string;
  className?: string;
  children: React.ReactNode;
  "aria-label"?: string;
  "aria-current"?: "page";
};

/**
 * A link between stats pages that keeps the selected period. Offline it is
 * a plain <a>: a full page load is served by the service worker's page
 * cache, whereas a client-side navigation would wait on the server.
 */
export function StatsLink({ href, ...props }: StatsLinkProps) {
  const online = useOnlineStatus();
  const target = withPeriod(href, usePeriod());
  if (!online) return <a href={target} {...props} />;
  return <Link href={target} {...props} />;
}
