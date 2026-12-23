import { describe, expect, it } from "vitest";
import {
  defaultPlanFor,
  formatDistance,
  formatDuration,
  formatDurationSet,
  formatMinutesTotal,
  parseDuration,
  parseTrackMode,
} from "./trackMode";

describe("parseTrackMode", () => {
  it("reads duration, and anything else as reps", () => {
    expect(parseTrackMode("duration")).toBe("duration");
    expect(parseTrackMode("reps")).toBe("reps");
    expect(parseTrackMode(undefined)).toBe("reps");
    expect(parseTrackMode("time")).toBe("reps");
  });
});

describe("defaultPlanFor", () => {
  it("starts a cardio exercise at 1 × 20 min, the others in reps", () => {
    expect(defaultPlanFor({ category: "cardio", bodyPart: "cardio" })).toEqual({
      trackMode: "duration",
      plannedSets: 1,
      plannedDurationSec: 1200,
    });
    expect(defaultPlanFor({ category: "strength", bodyPart: "chest" })).toEqual({
      trackMode: "reps",
      plannedDurationSec: null,
    });
  });
});

describe("formatDuration / parseDuration", () => {
  it("shows a clock", () => {
    expect(formatDuration(45)).toBe("0:45");
    expect(formatDuration(1200)).toBe("20:00");
    expect(formatDuration(3930)).toBe("1:05:30");
  });

  it("reads minutes, m:ss and h:mm:ss", () => {
    expect(parseDuration("20")).toBe(1200);
    expect(parseDuration("20,5")).toBe(1230);
    expect(parseDuration("0:45")).toBe(45);
    expect(parseDuration("1:05:30")).toBe(3930);
    expect(parseDuration(" 12:30 ")).toBe(750);
  });

  it("refuses what is not a duration", () => {
    expect(parseDuration("")).toBeNull();
    expect(parseDuration("abc")).toBeNull();
    expect(parseDuration("1:75")).toBeNull();
    expect(parseDuration("1:2:3:4")).toBeNull();
    expect(parseDuration("2000")).toBeNull(); // more than 24 h
  });
});

describe("formats", () => {
  it("shows distance with a French comma and a set as time · distance", () => {
    expect(formatDistance(3.2)).toBe("3,2 km");
    expect(formatDurationSet({ durationSec: 1200, distanceKm: 3.2 })).toBe("20:00 · 3,2 km");
    expect(formatDurationSet({ durationSec: 45, distanceKm: null })).toBe("0:45");
  });

  it("shows a total of minutes", () => {
    expect(formatMinutesTotal(40)).toBe("40 s");
    expect(formatMinutesTotal(45 * 60)).toBe("45 min");
    expect(formatMinutesTotal(125 * 60)).toBe("2 h 05");
  });
});
