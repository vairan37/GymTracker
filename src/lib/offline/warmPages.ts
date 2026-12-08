import { localDb } from "./db";
import { STATS_PAGES_CACHE, statsPageCacheKey } from "./cacheNames";
import { MUSCLE_GROUPS } from "@/lib/stats";

/** After a sync: makes the pages this account can reach available offline. */
export async function warmOfflinePages() {
  const exerciseIds = [...new Set((await localDb.workoutExercises.toArray()).map((we) => we.exerciseId))];
  await warmStatsPages(exerciseIds);
}

/**
 * Puts the HTML of every stats page this user can reach into the service
 * worker's cache, so a detail page never opened online still opens offline.
 * Pages already cached are skipped; the HTML holds no user data.
 */
async function warmStatsPages(exerciseIds: readonly string[]) {
  if (typeof caches === "undefined" || !navigator.serviceWorker?.controller) return;
  const paths = [
    "/stats",
    "/stats/seances",
    "/stats/exercices",
    "/stats/muscles",
    ...MUSCLE_GROUPS.map((g) => `/stats/muscles/${g.slug}`),
    ...exerciseIds.map((id) => `/stats/exercices/${encodeURIComponent(id)}`),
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
