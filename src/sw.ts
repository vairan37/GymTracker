import { defaultCache } from "@serwist/next/worker";
import {
  Serwist,
  CacheFirst,
  NetworkFirst,
  NetworkOnly,
  StaleWhileRevalidate,
  ExpirationPlugin,
  type RouteHandlerCallback,
  type RuntimeCaching,
  type SerwistPlugin,
} from "serwist";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import {
  APP_PAGES_CACHE,
  EXERCISES_API_CACHE,
  MEDIA_CACHE,
  STATS_PAGES_CACHE,
  WORKOUT_MEDIA_CACHE,
  appPageCacheKey,
  statsPageCacheKey,
} from "./lib/offline/cacheNames";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// A page answered by a redirect (an expired session sent to /login) or an
// error is never stored under the page's URL.
const pagesOnly = {
  cacheWillUpdate: async ({ response }: { response: Response }) =>
    response.status === 200 && !response.redirected ? response : null,
};

// Media (thumbnails + demo GIFs) is 139 MB across the dataset — never
// precached. The account's workout exercises are fetched into their own
// cache after each sync (src/lib/offline/warmPages.ts); anything else is
// cached the first time it's viewed, capped so a long browsing session
// can't unboundedly grow the cache.
const viewedMedia = new CacheFirst({
  cacheName: MEDIA_CACHE,
  plugins: [
    new ExpirationPlugin({
      maxEntries: 400,
      maxAgeSeconds: 60 * 60 * 24 * 90,
    }),
  ],
});
const mediaCaching: RuntimeCaching = {
  matcher: /\/media\/(images|videos)\/.+$/,
  handler: async (options) => {
    const own = await caches.open(WORKOUT_MEDIA_CACHE).then((c) => c.match(options.request));
    return own ?? viewedMedia.handle(options);
  },
};

// A poor connection (a gym basement) keeps navigator.onLine true while
// requests hang. Once a request has timed out (or the page's sync engine
// says so, src/lib/offline/network.ts), the network counts as slow for a
// minute: the client shells are then served from the cache at once and
// their RSC requests fail straight away, which makes Next fall back to a
// full page load — served from the cache too.
const SLOW_WINDOW_MS = 60_000;
let slowUntil = 0;
const isSlow = () => Date.now() < slowUntil;
const markSlow = () => {
  slowUntil = Date.now() + SLOW_WINDOW_MS;
};
const markOk = () => {
  slowUntil = 0;
};

self.addEventListener("message", (event) => {
  const type = (event.data as { type?: string } | null)?.type;
  if (type === "network-slow") markSlow();
  else if (type === "network-ok") markOk();
});

// NetworkFirst reads its cache only when the network failed or timed out.
const fallbackMarksSlow = {
  cachedResponseWillBeUsed: async ({ cachedResponse }: { cachedResponse?: Response }) => {
    markSlow();
    return cachedResponse;
  },
};
// A quick answer (the background refresh while slow) means the network is back.
const quickAnswerClearsSlow = {
  requestWillFetch: async ({ request, state }: { request: Request; state?: Record<string, unknown> }) => {
    if (state) state.startedAt = Date.now();
    return request;
  },
  fetchDidSucceed: async ({ response, state }: { response: Response; state?: Record<string, unknown> }) => {
    if (typeof state?.startedAt === "number" && Date.now() - state.startedAt < 1000) markOk();
    return response;
  },
};

/**
 * A client shell's HTML (the data comes from IndexedDB, so a cached copy is
 * complete): network first with a 3 s timeout, or the cache at once (then
 * refreshed in the background) while the network is slow.
 */
function shellPages(cacheName: string, cacheKey: (url: string) => string, extraPlugins: SerwistPlugin[] = []) {
  const plugins: SerwistPlugin[] = [
    { cacheKeyWillBeUsed: async ({ request }) => cacheKey(request.url) },
    pagesOnly,
    quickAnswerClearsSlow,
    ...extraPlugins,
  ];
  const networkFirst = new NetworkFirst({ cacheName, networkTimeoutSeconds: 3, plugins: [...plugins, fallbackMarksSlow] });
  const cacheFirst = new StaleWhileRevalidate({ cacheName, plugins });
  return ((options) => (isSlow() ? cacheFirst : networkFirst).handle(options)) satisfies RouteHandlerCallback;
}

const APP_SHELL_PATH = /^\/(workouts(\/[^/]+\/active)?)?\/?$/;
const isStatsPath = (pathname: string) => pathname === "/stats" || pathname.startsWith("/stats/");

// The client shells read from IndexedDB (home, workouts list, running
// session): complete offline once cached. Documents only — their RSC
// requests are handled by shellRscCaching below.
const appPagesCaching: RuntimeCaching = {
  matcher: ({ request, url, sameOrigin }) =>
    sameOrigin && request.headers.get("RSC") !== "1" && APP_SHELL_PATH.test(url.pathname),
  handler: shellPages(APP_PAGES_CACHE, appPageCacheKey),
};

// A client navigation to a shell: its RSC payload can't come from the
// cache, so it fails fast (3 s, or at once while slow) rather than hang;
// Next then loads the page in full, served by the shell caches.
const rscNetwork = new NetworkOnly({ networkTimeoutSeconds: 3 });
const shellRscCaching: RuntimeCaching = {
  matcher: ({ request, url, sameOrigin }) =>
    sameOrigin &&
    request.headers.get("RSC") === "1" &&
    (APP_SHELL_PATH.test(url.pathname) || isStatsPath(url.pathname)),
  handler: async (options) => {
    if (isSlow()) return Response.error();
    try {
      return await rscNetwork.handle(options);
    } catch (error) {
      markSlow();
      throw error;
    }
  },
};

// The exercise library is read-heavy and rarely changes: serve from cache
// instantly, refresh in the background.
// The one /api cache: the exercise catalog (list and detail) is the same
// for every account and holds no user data.
const exerciseApiCaching: RuntimeCaching = {
  matcher: ({ url, sameOrigin }) => sameOrigin && /^\/api\/exercises(\/[^/]+)?$/.test(url.pathname),
  handler: new StaleWhileRevalidate({ cacheName: EXERCISES_API_CACHE }),
};

const exercisePageCaching: RuntimeCaching = {
  matcher: ({ url, sameOrigin }) => sameOrigin && /^\/exercises(\/.*)?$/.test(url.pathname),
  handler: new StaleWhileRevalidate({ cacheName: "gymtracker-exercises-pages", plugins: [pagesOnly] }),
};

// The other workout pages (editor, new workout) are rendered on the server
// and edited online: prefer the network, fall back to the last copy seen.
const workoutPageCaching: RuntimeCaching = {
  matcher: /\/workouts(\/.*)?$/,
  handler: new NetworkFirst({
    cacheName: "gymtracker-workout-pages",
    networkTimeoutSeconds: 3,
    plugins: [pagesOnly],
  }),
};

// Every other /api route answers for the signed-in user under a URL shared
// by all accounts: never cached (the default "apis" rule below would).
// What must work offline lives in IndexedDB (src/lib/offline).
const userApiNetworkOnly: RuntimeCaching = {
  matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/api/"),
  handler: new NetworkOnly(),
};

// Stats pages are client shells (the numbers come from IndexedDB), so a
// cached copy is complete offline. One entry per path: the period query
// string doesn't change the HTML.
const statsPageCaching: RuntimeCaching = {
  matcher: ({ request, url, sameOrigin }) =>
    sameOrigin && isStatsPath(url.pathname) && request.headers.get("RSC") !== "1",
  handler: shellPages(STATS_PAGES_CACHE, statsPageCacheKey, [
    new ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 60 }),
  ]),
};

// The old "Progrès" pages (now /stats, see next.config.ts redirects) may
// still sit in a device's page caches: send them to /stats even offline
// rather than serve the stale page.
const oldProgressRedirect: RuntimeCaching = {
  matcher: ({ url, sameOrigin }) => sameOrigin && /^\/history(\/[^/]+)?\/?$/.test(url.pathname),
  handler: async ({ url }) => {
    const id = /^\/history\/([^/]+)/.exec(url.pathname)?.[1];
    return Response.redirect(new URL(id ? `/stats/exercices/${id}` : "/stats", url.origin).href, 308);
  },
};

// Pages opened by an emailed link: never stored, a cached request could keep
// what follows the "#", the token.
const emailLinkPages: RuntimeCaching = {
  matcher: ({ url, sameOrigin }) => sameOrigin && /^\/(confirm-email|reset-password)\/?$/.test(url.pathname),
  handler: new NetworkOnly(),
};

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    emailLinkPages,
    mediaCaching,
    oldProgressRedirect,
    exerciseApiCaching,
    exercisePageCaching,
    userApiNetworkOnly,
    shellRscCaching,
    appPagesCaching,
    workoutPageCaching,
    statsPageCaching,
    ...defaultCache,
  ],
  fallbacks: {
    entries: [
      {
        url: "/offline",
        matcher: ({ request }) => request.destination === "document",
      },
    ],
  },
});

serwist.addEventListeners();

// A new deployment: cached pages point at the previous build's chunks,
// which the precache no longer holds. Dropped here, they're fetched again
// by the pages' next sync (warmOfflinePages), against this build.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([APP_PAGES_CACHE, STATS_PAGES_CACHE, "gymtracker-workout-pages"].map((name) => caches.delete(name)))
  );
});

// "Repos terminé" sent by /api/push/fire (see src/lib/server/push.ts). It
// shows even with the screen off or another app in front.
type RestPushPayload = { title: string; body: string; url: string; tag: string };

/** Whether a push message's JSON is the payload sent by the server. */
function isRestPushPayload(value: unknown): value is RestPushPayload {
  return (
    typeof value === "object" &&
    value !== null &&
    "title" in value &&
    typeof value.title === "string" &&
    "body" in value &&
    typeof value.body === "string" &&
    "url" in value &&
    typeof value.url === "string" &&
    "tag" in value &&
    typeof value.tag === "string"
  );
}

self.addEventListener("push", (event) => {
  let json: unknown = null;
  try {
    json = event.data?.json();
  } catch {
    json = null;
  }
  if (!isRestPushPayload(json)) return;
  const data = json;
  const options: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body: data.body,
    tag: data.tag,
    renotify: true,
    vibrate: [300, 120, 300],
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    data: { url: data.url },
  };
  event.waitUntil(self.registration.showNotification(data.title, options));
});

// Tap on the notification: back to the session, reusing an open window.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data: unknown = event.notification.data;
  const url = typeof data === "object" && data !== null && "url" in data ? data.url : undefined;
  const path = typeof url === "string" ? url : "/workouts";
  const target = new URL(path.startsWith("/") ? path : "/workouts", self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client && client.url !== target) await client.navigate(target);
          return;
        }
      }
      await self.clients.openWindow(target);
    })()
  );
});
