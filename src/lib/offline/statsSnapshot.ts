import { localDb } from "./db";
import { isValidDataset, type FetchState } from "./statsState";
import { STATS_PAGES_CACHE, statsPageCacheKey } from "./cacheNames";
import { MUSCLE_GROUPS, STATS_DATASET_VERSION, type StatsDataset } from "@/lib/stats";

export type FetchResult = "ok" | "unauthorized" | "error";

let inFlight: { userId: string; promise: Promise<FetchResult> } | null = null;
const downloadListeners = new Set<() => void>();
const notifyDownload = () => downloadListeners.forEach((l) => l());

/** Whether the last download for this user failed; cleared by the next success. */
let lastFailedUserId: string | null = null;

/** For useSyncExternalStore: the download state of a user's snapshot. */
export const snapshotDownload = {
  subscribe(listener: () => void) {
    downloadListeners.add(listener);
    return () => {
      downloadListeners.delete(listener);
    };
  },
  state(userId: string): FetchState {
    if (inFlight?.userId === userId) return "loading";
    return lastFailedUserId === userId ? "error" : "idle";
  },
};

/**
 * Downloads the user's stats snapshot and stores it, dropping every other
 * stored snapshot (another account, an older format) in the same step.
 * Concurrent calls for the same user share one request.
 */
export function downloadStatsSnapshot(userId: string): Promise<FetchResult> {
  if (inFlight?.userId === userId) return inFlight.promise;
  const promise = download(userId)
    .then((result) => {
      lastFailedUserId = result === "ok" ? null : userId;
      return result;
    })
    .finally(() => {
      if (inFlight?.promise === promise) inFlight = null;
      notifyDownload();
    });
  inFlight = { userId, promise };
  notifyDownload();
  return promise;
}

async function download(userId: string): Promise<FetchResult> {
  try {
    const res = await fetch("/api/stats/dataset", { cache: "no-store" });
    if (res.status === 401) return "unauthorized";
    if (!res.ok) return "error";
    const dataset: unknown = await res.json();
    // A response for another account (session switched mid-flight) is never stored.
    if (!isValidDataset(dataset, userId)) return "error";
    await localDb.transaction("rw", localDb.statsSnapshots, async () => {
      await localDb.statsSnapshots.where("userId").notEqual(userId).delete();
      await localDb.statsSnapshots.put({
        userId,
        version: STATS_DATASET_VERSION,
        fetchedAt: new Date().toISOString(),
        dataset,
      });
    });
    void warmStatsPages(dataset);
    return "ok";
  } catch {
    return "error";
  }
}

/** Drops snapshots that don't belong to `userId` (left by an account that never logged out). */
export async function dropOtherStatsSnapshots(userId: string) {
  await localDb.statsSnapshots.where("userId").notEqual(userId).delete();
}

/** Forgets every stored snapshot. Called at logout. */
export async function clearStatsSnapshots() {
  await localDb.statsSnapshots.clear();
}

/**
 * Puts the HTML of every stats page this user can reach into the service
 * worker's cache, so a detail page never opened online still opens offline.
 * Pages already cached are skipped; the HTML holds no user data.
 */
async function warmStatsPages(dataset: StatsDataset) {
  if (typeof caches === "undefined" || !navigator.serviceWorker?.controller) return;
  const paths = [
    "/stats",
    "/stats/seances",
    "/stats/exercices",
    "/stats/muscles",
    ...MUSCLE_GROUPS.map((g) => `/stats/muscles/${g.slug}`),
    ...Object.keys(dataset.exercises).map((id) => `/stats/exercices/${encodeURIComponent(id)}`),
  ];
  try {
    const cache = await caches.open(STATS_PAGES_CACHE);
    for (const path of paths) {
      const url = new URL(path, location.origin).href;
      if (await cache.match(statsPageCacheKey(url))) continue;
      // Goes through the service worker, which stores the page.
      await fetch(url, { headers: { Accept: "text/html" }, credentials: "same-origin" }).catch(() => {});
    }
  } catch {
    // Best effort: pages opened online are cached anyway.
  }
}
