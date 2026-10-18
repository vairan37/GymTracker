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

// Monday 19 October 2026, mid-afternoon.
const today = new Date(2026, 9, 19, 15, 0);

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
    expect(r.start).toEqual(new Date(2026, 9, 13));
    expect(inRange(new Date(2026, 9, 13, 0, 0), r)).toBe(true);
    expect(inRange(new Date(2026, 9, 12, 23, 59), r)).toBe(false);
    expect(inRange(new Date(2026, 9, 19, 23, 0), r)).toBe(true);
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
    expect(prev.start).toEqual(new Date(2026, 9, 6));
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
    expect(bucketUnitFor(periodRange("tout", today), new Date(2026, 8, 1))).toBe("week");
    expect(bucketUnitFor(periodRange("tout", today), new Date(2025, 0, 1))).toBe("month");
  });

  it("builds contiguous Monday-aligned weeks covering the range", () => {
    const weeks = timeBuckets(periodRange("30j", today), "week", null);
    expect(weeks[0].start).toEqual(new Date(2026, 8, 14)); // Monday before 20 Sept
    expect(weeks[weeks.length - 1].start).toEqual(new Date(2026, 9, 19)); // this week
    for (let i = 1; i < weeks.length; i++) expect(weeks[i].start.getTime()).toBe(weeks[i - 1].end.getTime() + 1);
  });

  it("starts an open range at the first data day, and is empty without one", () => {
    expect(timeBuckets(periodRange("tout", today), "month", null)).toEqual([]);
    const months = timeBuckets(periodRange("tout", today), "month", new Date(2026, 7, 20));
    expect(months.map((m) => m.key)).toEqual(["2026-08-01", "2026-09-01", "2026-10-01"]);
  });

  it("finds a day's bucket", () => {
    const days = timeBuckets(periodRange("7j", today), "day", null);
    expect(days).toHaveLength(7);
    expect(bucketIndexOf(days, new Date(2026, 9, 13, 8))).toBe(0);
    expect(bucketIndexOf(days, new Date(2026, 9, 19, 22))).toBe(6);
    expect(bucketIndexOf(days, new Date(2026, 9, 12, 22))).toBe(-1);
  });

  it("counts weeks in a range", () => {
    expect(weeksIn(periodRange("7j", today), null)).toBeCloseTo(1, 0);
    expect(weeksIn(periodRange("tout", today), null)).toBe(1);
  });
});
