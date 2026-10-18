import { describe, expect, it } from "vitest";
import { cachesToClearOnLogout, statsPageCacheKey } from "./cacheNames";

describe("cachesToClearOnLogout", () => {
  it("clears every cache that may hold the account's pages or API answers", () => {
    const names = [
      "pages",
      "pages-rsc",
      "pages-rsc-prefetch",
      "apis",
      "others",
      "cross-origin",
      "next-data",
      "static-data-assets",
      "gymtracker-workout-pages",
      "gymtracker-exercises-pages",
      "gymtracker-stats-pages",
      "some-future-cache",
    ];
    expect(cachesToClearOnLogout(names)).toEqual(names);
  });

  it("keeps public and static caches", () => {
    expect(
      cachesToClearOnLogout([
        "serwist-precache-v2-https://gym.example/",
        "gymtracker-media",
        "gymtracker-exercises-api",
        "google-fonts-webfonts",
        "next-static-js-assets",
        "next-image",
        "static-js-assets",
        "static-style-assets",
        "static-image-assets",
        "static-font-assets",
      ])
    ).toEqual([]);
  });
});

describe("statsPageCacheKey", () => {
  it("ignores the query string", () => {
    expect(statsPageCacheKey("https://g.app/stats/muscles/dos?periode=7j#x")).toBe("https://g.app/stats/muscles/dos");
  });
});
