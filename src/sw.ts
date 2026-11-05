import { defaultCache } from "@serwist/next/worker";
import {
  Serwist,
  CacheFirst,
  NetworkFirst,
  NetworkOnly,
  StaleWhileRevalidate,
  ExpirationPlugin,
  type RuntimeCaching,
} from "serwist";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { EXERCISES_API_CACHE, MEDIA_CACHE, STATS_PAGES_CACHE, statsPageCacheKey } from "./lib/offline/cacheNames";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

// Media (thumbnails + demo GIFs) is 139 MB across the dataset — never
// precached. It's cached the first time a piece is actually viewed, capped
// so a long browsing session can't unboundedly grow the cache.
const mediaCaching: RuntimeCaching = {
  matcher: /\/media\/(images|videos)\/.+$/,
  handler: new CacheFirst({
    cacheName: MEDIA_CACHE,
    plugins: [
      new ExpirationPlugin({
        maxEntries: 400,
        maxAgeSeconds: 60 * 60 * 24 * 90,
      }),
    ],
  }),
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
  handler: new StaleWhileRevalidate({ cacheName: "gymtracker-exercises-pages" }),
};

// Workout pages carry live session state — prefer the network, but fall
// back to whatever was last seen so a workout already opened once can still
// be reopened offline (the in-progress log itself lives in IndexedDB, not
// here; see src/lib/offline).
const workoutPageCaching: RuntimeCaching = {
  matcher: /\/workouts(\/.*)?$/,
  handler: new NetworkFirst({
    cacheName: "gymtracker-workout-pages",
    networkTimeoutSeconds: 3,
  }),
};

// Every other /api route answers for the signed-in user under a URL shared
// by all accounts: never cached (the default "apis" rule below would).
// What must work offline lives in IndexedDB (sets, stats snapshot).
const userApiNetworkOnly: RuntimeCaching = {
  matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/api/"),
  handler: new NetworkOnly(),
};

// Stats pages are client shells (the numbers come from IndexedDB), so a
// cached copy is complete offline. One entry per path: the period query
// string doesn't change the HTML.
const statsPageCaching: RuntimeCaching = {
  matcher: ({ request, url, sameOrigin }) =>
    sameOrigin &&
    (url.pathname === "/stats" || url.pathname.startsWith("/stats/")) &&
    request.headers.get("RSC") !== "1",
  handler: new NetworkFirst({
    cacheName: STATS_PAGES_CACHE,
    networkTimeoutSeconds: 3,
    plugins: [
      { cacheKeyWillBeUsed: async ({ request }) => statsPageCacheKey(request.url) },
      new ExpirationPlugin({ maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 60 }),
    ],
  }),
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

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    mediaCaching,
    oldProgressRedirect,
    exerciseApiCaching,
    exercisePageCaching,
    userApiNetworkOnly,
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

// "Repos terminé" sent by /api/push/fire (see src/lib/server/push.ts). It
// shows even with the screen off or another app in front.
type RestPushPayload = { title: string; body: string; url: string; tag: string };

self.addEventListener("push", (event) => {
  let data: RestPushPayload | null = null;
  try {
    data = event.data?.json() as RestPushPayload;
  } catch {
    data = null;
  }
  if (!data) return;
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
  const path = (event.notification.data as { url?: string } | null)?.url ?? "/workouts";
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
