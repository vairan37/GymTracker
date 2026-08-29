import { defaultCache } from "@serwist/next/worker";
import {
  Serwist,
  CacheFirst,
  NetworkFirst,
  StaleWhileRevalidate,
  ExpirationPlugin,
  type RuntimeCaching,
} from "serwist";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";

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
    cacheName: "gymtracker-media",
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
const exerciseApiCaching: RuntimeCaching = {
  matcher: /\/api\/exercises(\?.*)?$/,
  handler: new StaleWhileRevalidate({ cacheName: "gymtracker-exercises-api" }),
};

const exercisePageCaching: RuntimeCaching = {
  matcher: /\/exercises(\/.*)?$/,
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

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: [
    mediaCaching,
    exerciseApiCaching,
    exercisePageCaching,
    workoutPageCaching,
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
