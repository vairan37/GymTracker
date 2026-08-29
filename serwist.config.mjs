/** @type {import("@serwist/build").InjectManifestOptions} */
const config = {
  swSrc: "src/sw.ts",
  swDest: "public/sw.js",
  globDirectory: "public",
  // Only the tiny app-shell assets are precached at install time. Exercise
  // thumbnails/GIFs (139 MB) are intentionally excluded — they're cached at
  // runtime the first time each one is actually viewed (see src/sw.ts).
  globPatterns: ["icons/**/*.png", "manifest.json"],
  // The offline fallback is a Next.js route, not a static file under
  // public/, so globPatterns can't see it — add it to the precache by URL
  // instead. Bump the revision if offline/page.tsx's content changes.
  additionalPrecacheEntries: [{ url: "/offline", revision: "1" }],
};

export default config;
