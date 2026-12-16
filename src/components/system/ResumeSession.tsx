"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { readActiveSessionMarker, resumeTarget } from "@/lib/resumeSession";
import { openSession } from "@/lib/offline/startSession";

// Once per page load: later client navigations to /workouts are the user's.
let checked = false;

/** A fresh start of the installed app, at its start_url. */
function isLaunch(): boolean {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!standalone) return false;
  const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  return (!nav || nav.type === "navigate") && !document.referrer;
}

/** Relaunched after the system killed it mid-session: back to the session. */
export function ResumeSession() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (checked) return;
    checked = true;
    const href = resumeTarget({
      marker: readActiveSessionMarker(),
      now: Date.now(),
      pathname,
      search: window.location.search,
      launched: isLaunch(),
    });
    if (!href) return;
    const id = decodeURIComponent(/^\/workouts\/([^/]+)\/active/.exec(href)?.[1] ?? "");
    if (id) openSession(id, router.replace);
  }, [pathname, router]);

  return null;
}
