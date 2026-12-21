"use client";

import { useSyncExternalStore } from "react";
import { isEffectivelyOffline, subscribeNetworkSlow } from "./network";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  const unsubscribeSlow = subscribeNetworkSlow(onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
    unsubscribeSlow();
  };
}

/**
 * Whether the app can count on the network: false offline, and also on a
 * connection too slow to wait on (see ./network). Hydrates as "online"
 * (what the server rendered), then switches right after: an offline first
 * render would otherwise differ from the server's HTML (pages served from
 * the cache).
 */
export function useOnlineStatus() {
  return useSyncExternalStore(
    subscribe,
    () => !isEffectivelyOffline(),
    () => true
  );
}
