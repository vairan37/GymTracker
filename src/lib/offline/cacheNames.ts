// Shared by the service worker (src/sw.ts) and the pages, so both name the
// same Cache Storage buckets. No imports: the worker bundles this file alone.

export const MEDIA_CACHE = "gymtracker-media";
export const EXERCISES_API_CACHE = "gymtracker-exercises-api";

/** HTML of the /stats pages. They carry no user data — the stats come from IndexedDB. */
export const STATS_PAGES_CACHE = "gymtracker-stats-pages";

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

/** Deletes every Cache Storage bucket that may hold the signed-in user's data. */
export async function clearUserCaches(): Promise<void> {
  if (typeof caches === "undefined") return;
  const names = await caches.keys();
  await Promise.all(cachesToClearOnLogout(names).map((name) => caches.delete(name)));
}
