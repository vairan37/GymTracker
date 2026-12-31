import { describe, expect, it } from "vitest";
import {
  defaultPlanFor,
  formatDistance,
  formatDuration,
  formatDurationSet,
  formatMinutesTotal,
  formatCardioTotal,
  parseDistance,
  parseDuration,
  parseTrackMode,
  trackModePatch,
  typeDistance,
  typeDuration,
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

describe("distance mode", () => {
  it("is read as such, and starts at 5 km", () => {
    expect(parseTrackMode("distance")).toBe("distance");
    expect(trackModePatch({}, { category: "cardio" }, "distance")).toEqual({
      trackMode: "distance",
      plannedSetType: "normal",
      plannedDistanceKm: 5,
    });
    expect(trackModePatch({ plannedDistanceKm: 2 }, {}, "distance").plannedDistanceKm).toBe(2);
  });

  it("leaves out the time of a set that was not timed", () => {
    expect(formatDurationSet({ durationSec: 0, distanceKm: 5 })).toBe("5 km");
    expect(formatDurationSet({ durationSec: 1200, distanceKm: 3.2 })).toBe("20:00 · 3,2 km");
    expect(formatDurationSet({ durationSec: 0, distanceKm: null })).toBe("—");
  });

  it("sums up time and distance, either alone", () => {
    expect(formatCardioTotal(2700, 5)).toBe("45 min · 5 km");
    expect(formatCardioTotal(0, 5)).toBe("5 km");
    expect(formatCardioTotal(2700, null)).toBe("45 min");
    expect(formatCardioTotal(0, null)).toBe("");
  });
});

describe("typing in the boxes", () => {
  it("only lets a distance in", () => {
    expect(typeDistance("coucou", "")).toBe("");
    expect(typeDistance("2,4a", "2,4")).toBe("2,4");
    expect(typeDistance("2,4,", "2,4")).toBe("2,4");
    expect(typeDistance("2,456", "2,45")).toBe("2,45");
    expect(typeDistance("99999", "9999")).toBe("9999");
    expect(typeDistance("-5", "")).toBe("");
    expect(typeDistance("2.", "2")).toBe("2,");
    expect(typeDistance(",5", ",")).toBe(",5");
    expect(typeDistance("3.2 km", "")).toBe("3,2");
    expect(typeDistance("", "2")).toBe("");
  });

  it("only lets a time in", () => {
    expect(typeDuration("coucou", "20:00")).toBe("20:00");
    expect(typeDuration("1h05", "")).toBe("");
    for (const text of ["", "20", "20:", "1:05:30", "20,5"]) expect(typeDuration(text, "x")).toBe(text);
  });
});

describe("parseDistance", () => {
  it("reads kilometres, comma or dot", () => {
    expect(parseDistance("3,2")).toBe(3.2);
    expect(parseDistance(" 5 ")).toBe(5);
    expect(parseDistance("3.256")).toBe(3.26);
    expect(parseDistance("3,2 km")).toBe(3.2);
  });

  it("reads empty and 0 as no distance", () => {
    expect(parseDistance("")).toBeNull();
    expect(parseDistance("0")).toBeNull();
  });

  it("refuses what is not a distance", () => {
    expect(parseDistance("abc")).toBeUndefined();
    expect(parseDistance("-2")).toBeUndefined();
    expect(parseDistance("1001")).toBeUndefined();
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
