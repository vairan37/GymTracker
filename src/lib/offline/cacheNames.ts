// Shared by the service worker (src/sw.ts) and the pages, so both name the
// same Cache Storage buckets. No imports: the worker bundles this file alone.

export const MEDIA_CACHE = "gymtracker-media";
export const EXERCISES_API_CACHE = "gymtracker-exercises-api";

/**
 * Media (thumbnail + GIF) of the exercises in the account's workouts, put
 * there after each sync so a session shows them offline. Not capped like
 * MEDIA_CACHE (browsing the library can't evict them); cleared at logout.
 */
export const WORKOUT_MEDIA_CACHE = "gymtracker-workout-media";

/** HTML of the /stats pages. No workout data in them (the stats come from IndexedDB), only the theme. */
export const STATS_PAGES_CACHE = "gymtracker-stats-pages";

/** HTML of the client shells read from IndexedDB: home, lists, running session. */
export const APP_PAGES_CACHE = "gymtracker-app-pages";

/**
 * Every running session shares one cached page: the shell reads the
 * session id from the address bar, so a session started offline (whose
 * page was never fetched) opens from it.
 */
export function appPageCacheKey(url: string): string {
  const u = new URL(url);
  u.search = "";
  u.hash = "";
  u.pathname = u.pathname.replace(/^\/workouts\/[^/]+\/active\/?$/, "/workouts/_/active");
  return u.href;
}

/** The /stats page HTML doesn't depend on the query string (the period is read on the client). */
export function statsPageCacheKey(url: string): string {
  const u = new URL(url);
  u.search = "";
  u.hash = "";
  return u.href;
}

/**
 * Caches that hold only public or static content and survive a logout: the
 * precache, exercise media and catalog, fonts, scripts, styles, images.
 * Everything else — page HTML, RSC payloads, the default "apis" and
 * "others" buckets, any cache added later — may carry the account's data
 * and is deleted.
 */
const KEPT_ON_LOGOUT = [
  /precache/,
  new RegExp(`^${MEDIA_CACHE}$`),
  new RegExp(`^${EXERCISES_API_CACHE}$`),
  /^google-fonts-/,
  /^next-static-js-assets$/,
  /^next-image$/,
  /^static-(audio|font|image|js|style|video)-assets$/,
];

export function cachesToClearOnLogout(names: readonly string[]): string[] {
  return names.filter((name) => !KEPT_ON_LOGOUT.some((keep) => keep.test(name)));
}

/**
 * Deletes every Cache Storage bucket that may hold the signed-in user's data.
 *
 * @param exercises - The exercise answers too: the account's own are among them.
 */
export async function clearUserCaches({ exercises = false } = {}): Promise<void> {
  if (typeof caches === "undefined") return;
  const names = await caches.keys();
  const cleared = cachesToClearOnLogout(names).concat(exercises ? EXERCISES_API_CACHE : []);
  await Promise.all(cleared.map((name) => caches.delete(name)));
}
