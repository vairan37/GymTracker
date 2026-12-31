import { describe, expect, it } from "vitest";
import { elapsedSec, goalProgress, justReached, parseChrono, pauseChrono, resumeChrono } from "./chrono";

describe("chrono", () => {
  it("counts whole seconds from the start, from the clock", () => {
    expect(elapsedSec({ key: "a", startedAt: 1_000, doneMs: 0 }, 61_999)).toBe(60);
    expect(elapsedSec({ key: "a", startedAt: 5_000, doneMs: 0 }, 1_000)).toBe(0);
  });

  it("caps at 24 h", () => {
    expect(elapsedSec({ key: "a", startedAt: 0, doneMs: 0 }, 3 * 24 * 3600 * 1000)).toBe(24 * 3600);
  });

  it("holds its time while paused and carries on from it", () => {
    const paused = pauseChrono({ key: "a", startedAt: 0, doneMs: 0 }, 10_600);
    expect(paused).toEqual({ key: "a", startedAt: null, doneMs: 10_600 });
    expect(elapsedSec(paused, 500_000)).toBe(10);
    const resumed = resumeChrono(paused, 500_000);
    // The two parts add up in ms: 10.6 s + 5.4 s.
    expect(elapsedSec(resumed, 505_400)).toBe(16);
  });

  it("ignores a pause when paused and a resume when running", () => {
    const paused = { key: "a", startedAt: null, doneMs: 4_000 };
    expect(pauseChrono(paused, 9_000)).toEqual(paused);
    const running = { key: "a", startedAt: 1_000, doneMs: 4_000 };
    expect(resumeChrono(running, 9_000)).toEqual(running);
  });

  it("fills up to the goal, then counts what goes past it", () => {
    expect(goalProgress(300, 1200)).toEqual({ ratio: 0.25, overSec: null });
    expect(goalProgress(1200, 1200)).toEqual({ ratio: 1, overSec: 0 });
    expect(goalProgress(1272, 1200)).toEqual({ ratio: 1, overSec: 72 });
    // No planned time: nothing to fill.
    expect(goalProgress(300, null)).toEqual({ ratio: 0, overSec: null });
  });

  it("signals the goal once, as it is reached and not long after", () => {
    expect(justReached(1199, 1200, 1200)).toBe(true);
    expect(justReached(1200, 1201, 1200)).toBe(false);
    expect(justReached(1100, 1150, 1200)).toBe(false);
    // Back from the background well past it: too late to buzz.
    expect(justReached(900, 1500, 1200)).toBe(false);
    expect(justReached(10, 20, null)).toBe(false);
  });

  it("reads only a well-formed stored chrono", () => {
    expect(parseChrono('{"key":"we1","startedAt":123,"doneMs":50}')).toEqual({ key: "we1", startedAt: 123, doneMs: 50 });
    expect(parseChrono('{"key":"we1","startedAt":null,"doneMs":50}')).toEqual({ key: "we1", startedAt: null, doneMs: 50 });
    // Stored before the pause existed.
    expect(parseChrono('{"key":"we1","startedAt":123}')).toEqual({ key: "we1", startedAt: 123, doneMs: 0 });
    expect(parseChrono(null)).toBeNull();
    expect(parseChrono("nope")).toBeNull();
    expect(parseChrono('{"key":1,"startedAt":"x"}')).toBeNull();
    expect(parseChrono('{"key":"we1"}')).toBeNull();
  });
});
