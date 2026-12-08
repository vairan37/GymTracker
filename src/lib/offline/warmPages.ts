import { localDb } from "./db";
import {
  APP_PAGES_CACHE,
  STATS_PAGES_CACHE,
  WORKOUT_MEDIA_CACHE,
  appPageCacheKey,
  statsPageCacheKey,
} from "./cacheNames";
import { MUSCLE_GROUPS } from "@/lib/stats";

let warming = false;

/**
 * After a sync: makes what this account uses available offline — the
 * pages read from IndexedDB and the media of the exercises in its
 * workouts (not the whole catalogue). Already-cached entries are skipped.
 */
export async function warmOfflinePages() {
  if (warming || typeof caches === "undefined" || !navigator.serviceWorker?.controller) return;
  warming = true;
  try {
    const exerciseIds = [...new Set((await localDb.workoutExercises.toArray()).map((we) => we.exerciseId))];
    await warmAppPages();
    await warmWorkoutMedia();
    await warmStatsPages(exerciseIds);
  } finally {
    warming = false;
  }
}

/** Home, workouts list and the running-session shell (one copy for every session). */
async function warmAppPages() {
  try {
    const cache = await caches.open(APP_PAGES_CACHE);
    for (const path of ["/", "/workouts", "/workouts/_/active"]) {
      const url = new URL(path, location.origin).href;
      if (await cache.match(appPageCacheKey(url))) continue;
      // Goes through the service worker, which stores the page.
      await fetch(url, { headers: { Accept: "text/html" }, credentials: "same-origin" }).catch(() => {});
    }
  } catch {
    // Best effort: pages opened online are cached anyway.
  }
}

/** Thumbnails and GIFs of the exercises in the account's workouts; drops those no longer used. */
async function warmWorkoutMedia() {
  try {
    const usedIds = new Set((await localDb.workoutExercises.toArray()).map((we) => we.exerciseId));
    const exercises = await localDb.exercises.bulkGet([...usedIds]);
    const urls = new Set(
      exercises
        .flatMap((e) => (e ? [e.image, e.gifUrl] : []))
        .filter((u) => u.startsWith("/media/"))
        .map((u) => new URL(u, location.origin).href)
    );
    const cache = await caches.open(WORKOUT_MEDIA_CACHE);
    for (const request of await cache.keys()) {
      if (!urls.has(request.url)) await cache.delete(request);
    }
    for (const url of urls) {
      if (await cache.match(url)) continue;
      await cache.add(url).catch(() => {});
    }
  } catch {
    // Best effort: retried after the next sync.
  }
}

/**
 * Puts the HTML of every stats page this user can reach into the service
 * worker's cache, so a detail page never opened online still opens offline.
 * Pages already cached are skipped; the HTML holds no workout data (only the theme).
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
