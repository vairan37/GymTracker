import { describe, expect, it } from "vitest";
import { safeCallbackPath } from "./safeRedirect";

const ORIGIN = "https://gym.raveau.dev";

describe("safeCallbackPath", () => {
  it("keeps an internal path, with its query and hash", () => {
    expect(safeCallbackPath("/workouts/42?tab=stats#top", ORIGIN)).toBe("/workouts/42?tab=stats#top");
  });

  it("turns an absolute URL on the app's own origin into a path (what Auth.js sends)", () => {
    expect(safeCallbackPath("https://gym.raveau.dev/stats", ORIGIN)).toBe("/stats");
  });

  it("falls back when there is no callback", () => {
    expect(safeCallbackPath(null, ORIGIN)).toBe("/workouts");
    expect(safeCallbackPath("", ORIGIN)).toBe("/workouts");
  });

  it.each([
    "https://evil.example/login",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "javascript:alert(1)",
    "data:text/html,hi",
    "http://gym.raveau.dev/stats",
    "https://gym.raveau.dev.evil.example/",
  ])("refuses %s", (raw) => {
    expect(safeCallbackPath(raw, ORIGIN)).toBe("/workouts");
  });
});
