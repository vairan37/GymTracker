// Shared by the service worker (src/sw.ts) and the pages, so both name the
// same Cache Storage buckets. No imports: the worker bundles this file alone.

/** HTML of the /stats pages. They carry no user data — the stats come from IndexedDB. */
export const STATS_PAGES_CACHE = "gymtracker-stats-pages";

/** The /stats page HTML doesn't depend on the query string (the period is read on the client). */
export function statsPageCacheKey(url: string): string {
  const u = new URL(url);
  u.search = "";
  u.hash = "";
  return u.href;
}
