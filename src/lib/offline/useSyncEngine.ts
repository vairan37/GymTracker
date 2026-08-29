"use client";

import { useEffect } from "react";
import { flushQueue } from "./sync";

/**
 * Drives the background sync loop: retries whenever the browser regains
 * connectivity, whenever the tab regains focus, and on a slow interval as a
 * catch-all (covers the case where the 'online' event doesn't fire, which
 * happens on some mobile browsers after a Wi-Fi/cellular handoff).
 */
export function useSyncEngine() {
  useEffect(() => {
    flushQueue();

    const onOnline = () => flushQueue();
    const onVisible = () => {
      if (document.visibilityState === "visible") flushQueue();
    };

    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    const interval = setInterval(() => flushQueue(), 20_000);

    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(interval);
    };
  }, []);
}
