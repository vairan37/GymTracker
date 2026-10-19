import { describe, expect, it } from "vitest";
import {
  bucketIndexOf,
  bucketUnitFor,
  inRange,
  parsePeriod,
  periodRange,
  previousRange,
  timeBuckets,
  weeksIn,
} from "./period";

/** An instant given as Paris wall-clock time (October 2026 before the 25th: UTC+2). */
const paris = (iso: string) => new Date(`${iso}+02:00`);
// Monday 19 October 2026, mid-afternoon in Paris.
const today = paris("2026-10-19T15:00:00");

describe("parsePeriod", () => {
  it("accepts the known keys and defaults to 30j", () => {
    expect(parsePeriod("7j")).toBe("7j");
    expect(parsePeriod("tout")).toBe("tout");
    expect(parsePeriod(["3m", "7j"])).toBe("3m");
    expect(parsePeriod(undefined)).toBe("30j");
    expect(parsePeriod("1an")).toBe("30j");
  });
});

describe("periodRange", () => {
  it("covers the last N calendar days, today included", () => {
    const r = periodRange("7j", today);
    expect(r.start).toEqual(paris("2026-10-13T00:00:00"));
    expect(inRange(paris("2026-10-13T00:00:00"), r)).toBe(true);
    expect(inRange(paris("2026-10-12T23:59:00"), r)).toBe(false);
    expect(inRange(paris("2026-10-19T23:00:00"), r)).toBe(true);
    expect(inRange(paris("2026-10-20T00:00:00"), r)).toBe(false);
  });

  it("has no lower bound for tout", () => {
    expect(periodRange("tout", today).start).toBeNull();
    expect(inRange(new Date(2000, 0, 1), periodRange("tout", today))).toBe(true);
  });
});

describe("previousRange", () => {
  it("is the same length, right before the current one", () => {
    const cur = periodRange("7j", today);
    const prev = previousRange("7j", today)!;
    expect(prev.start).toEqual(paris("2026-10-06T00:00:00"));
    expect(prev.end.getTime()).toBe(cur.start!.getTime() - 1);
  });

  it("does not exist for tout", () => {
    expect(previousRange("tout", today)).toBeNull();
  });
});

describe("buckets", () => {
  it("picks the unit from the span", () => {
    expect(bucketUnitFor(periodRange("7j", today), null)).toBe("day");
    expect(bucketUnitFor(periodRange("30j", today), null)).toBe("week");
    expect(bucketUnitFor(periodRange("3m", today), null)).toBe("week");
    expect(bucketUnitFor(periodRange("tout", today), paris("2026-09-01T12:00:00"))).toBe("week");
    expect(bucketUnitFor(periodRange("tout", today), paris("2025-01-01T12:00:00"))).toBe("month");
  });

  it("builds contiguous Monday-aligned weeks covering the range", () => {
    const weeks = timeBuckets(periodRange("30j", today), "week", null);
    expect(weeks[0].start).toEqual(paris("2026-09-14T00:00:00")); // Monday before 20 Sept
    expect(weeks[weeks.length - 1].start).toEqual(paris("2026-10-19T00:00:00")); // this week
    expect(weeks.map((w) => w.key)).toEqual(["2026-09-14", "2026-09-21", "2026-09-28", "2026-10-05", "2026-10-12", "2026-10-19"]);
    for (let i = 1; i < weeks.length; i++) expect(weeks[i].start.getTime()).toBe(weeks[i - 1].end.getTime() + 1);
  });

  it("starts an open range at the first data day, and is empty without one", () => {
    expect(timeBuckets(periodRange("tout", today), "month", null)).toEqual([]);
    const months = timeBuckets(periodRange("tout", today), "month", paris("2026-08-20T12:00:00"));
    expect(months.map((m) => m.key)).toEqual(["2026-08-01", "2026-09-01", "2026-10-01"]);
  });

  it("finds a day's bucket", () => {
    const days = timeBuckets(periodRange("7j", today), "day", null);
    expect(days).toHaveLength(7);
    expect(bucketIndexOf(days, paris("2026-10-13T08:00:00"))).toBe(0);
    expect(bucketIndexOf(days, paris("2026-10-19T22:00:00"))).toBe(6);
    expect(bucketIndexOf(days, paris("2026-10-12T22:00:00"))).toBe(-1);
  });

  it("counts weeks in a range", () => {
    expect(weeksIn(periodRange("7j", today), null)).toBeCloseTo(1, 0);
    expect(weeksIn(periodRange("tout", today), null)).toBe(1);
  });
});
