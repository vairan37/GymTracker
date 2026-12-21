"use client";

import { useEffect } from "react";
import { localDb } from "./db";
import { syncNow } from "./sync";
import { isNetworkSlow } from "./network";

/**
 * Drives the sync engine: at start, whenever the browser regains
 * connectivity or the tab regains focus, and on intervals as a
 * catch-all (the 'online' event doesn't always fire on mobile after a
 * Wi-Fi/cellular handoff). Local writes ask for a sync themselves.
 */
export function useSyncEngine() {
  useEffect(() => {
    // Keep IndexedDB when the browser is short of space: it may hold sets not synced yet.
    void navigator.storage?.persist?.().catch(() => {});
    void syncNow();

    const onOnline = () => void syncNow();
    const onVisible = () => {
      if (document.visibilityState === "visible") void syncNow();
    };

    // A new service worker (new deployment) dropped the cached pages: re-cache them.
    navigator.serviceWorker?.addEventListener("controllerchange", onOnline);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    // Pending edits retried every 20 s, and a slow network re-tested as often
    // (it stays "offline" until a sync answers fast); changes from other
    // devices pulled every 5 min.
    const retry = setInterval(async () => {
      if (isNetworkSlow() || (await localDb.outbox.count()) > 0) void syncNow();
    }, 20_000);
    const pull = setInterval(() => void syncNow(), 5 * 60_000);

    return () => {
      navigator.serviceWorker?.removeEventListener("controllerchange", onOnline);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(retry);
      clearInterval(pull);
    };
  }, []);
}
