// Runs after `next build` (npm "postbuild"): Serwist's Next configurator
// (Turbopack-compatible) lists the build's assets so the service worker
// precaches the app shell — every JS/CSS chunk and the self-hosted fonts —
// and the app opens offline. Pages are dynamic (the root layout reads the
// session's theme), so their HTML is cached at runtime instead (src/sw.ts).
import { serwist } from "@serwist/next/config";

export default serwist({
  swSrc: "src/sw.ts",
  swDest: "public/sw.js",
  precachePrerendered: false,
  // Never "public/**": exercise media (139 MB) is cached per use, see src/sw.ts.
  globPatterns: [
    ".next/static/**/*.{js,css,woff,woff2,ttf,png,svg,ico,webp,json}",
    "public/icons/**/*.png",
    "public/manifest.json",
  ],
  // The offline fallback is a Next.js route, not a static file: added by
  // URL, fetched again at every build (its HTML names the build's chunks).
  additionalPrecacheEntries: [{ url: "/offline", revision: String(Date.now()) }],
});
