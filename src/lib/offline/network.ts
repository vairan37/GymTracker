// A poor connection (a gym basement) leaves navigator.onLine at true while
// requests hang. The sync engine notices it (timeouts, slow answers) and
// flags the network as slow: the app then behaves as offline (full page
// loads served from the cache, no waiting on the server) until a sync
// answers fast again. The service worker is told too (src/sw.ts).

/** A sync slower than this marks the network slow. */
export const SLOW_SYNC_MS = 4000;
/** A sync request abandoned after this. */
export const SYNC_TIMEOUT_MS = 8000;

let slow = false;
const listeners = new Set<() => void>();

function tellServiceWorker(type: "network-slow" | "network-ok") {
  if (typeof navigator === "undefined") return;
  navigator.serviceWorker?.controller?.postMessage({ type });
}

function set(next: boolean) {
  if (slow === next) return;
  slow = next;
  tellServiceWorker(next ? "network-slow" : "network-ok");
  listeners.forEach((l) => l());
}

export const markNetworkSlow = () => set(true);
export const markNetworkOk = () => set(false);
export const isNetworkSlow = () => slow;

/** Offline, or online but too slow to wait on: use what's on the device. */
export function isEffectivelyOffline() {
  return (typeof navigator !== "undefined" && navigator.onLine === false) || slow;
}

export function subscribeNetworkSlow(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
