import { describe, expect, it } from "vitest";
import { civilDate, dayKeyOf, startOfDayInstant, weekKeyOf } from "./calendar";
import { periodRange, timeBuckets } from "./period";

describe("Paris weeks", () => {
  it("keeps a Sunday 23:00 session in its own week, not the next one", () => {
    // Sunday 18 Oct 2026, 23:00 in Paris = 21:00 UTC.
    expect(weekKeyOf(new Date("2026-10-18T21:00:00Z"))).toBe("2026-10-12");
    // Monday 19 Oct, 00:30 in Paris is still Sunday 22:30 in UTC — but it is Monday here.
    expect(weekKeyOf(new Date("2026-10-18T22:30:00Z"))).toBe("2026-10-19");
  });

  it("holds across the autumn change (Sunday 25 Oct 2026, 03:00 → 02:00)", () => {
    // Sunday 25 Oct, 23:00 in Paris, now UTC+1 = 22:00 UTC.
    expect(weekKeyOf(new Date("2026-10-25T22:00:00Z"))).toBe("2026-10-19");
    expect(dayKeyOf(new Date("2026-10-25T22:00:00Z"))).toBe("2026-10-25");
    // Monday 26 Oct, 00:30 in Paris = 23:30 UTC on Sunday.
    expect(weekKeyOf(new Date("2026-10-25T23:30:00Z"))).toBe("2026-10-26");
    // The repeated hour 02:00–03:00 belongs to Sunday either way.
    expect(dayKeyOf(new Date("2026-10-25T00:30:00Z"))).toBe("2026-10-25");
    expect(dayKeyOf(new Date("2026-10-25T01:30:00Z"))).toBe("2026-10-25");
  });

  it("holds across the spring change (Sunday 29 Mar 2026, 02:00 → 03:00)", () => {
    // Sunday 29 Mar, 23:00 in Paris, now UTC+2 = 21:00 UTC.
    expect(weekKeyOf(new Date("2026-03-29T21:00:00Z"))).toBe("2026-03-23");
    // Monday 30 Mar, 00:15 in Paris = 22:15 UTC on Sunday.
    expect(weekKeyOf(new Date("2026-03-29T22:15:00Z"))).toBe("2026-03-30");
    // Saturday 28 Mar, 23:30 in Paris, still UTC+1 = 22:30 UTC.
    expect(dayKeyOf(new Date("2026-03-28T22:30:00Z"))).toBe("2026-03-28");
  });

  it("finds Paris midnight on both sides of a change", () => {
    expect(startOfDayInstant({ y: 2026, m: 10, d: 25 }).toISOString()).toBe("2026-10-24T22:00:00.000Z");
    expect(startOfDayInstant({ y: 2026, m: 10, d: 26 }).toISOString()).toBe("2026-10-25T23:00:00.000Z");
    expect(startOfDayInstant({ y: 2026, m: 3, d: 29 }).toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(startOfDayInstant({ y: 2026, m: 3, d: 30 }).toISOString()).toBe("2026-03-29T22:00:00.000Z");
  });

  it("builds week buckets over a DST change: 23-hour and 25-hour days included", () => {
    const today = new Date("2026-11-04T12:00:00Z");
    const weeks = timeBuckets(periodRange("30j", today), "week", null);
    const w19 = weeks.find((w) => w.key === "2026-10-19")!;
    // Mon 19 Oct 00:00 (UTC+2) → Sun 25 Oct 23:59:59.999 (UTC+1): 7 days + 1 hour.
    expect(w19.start.toISOString()).toBe("2026-10-18T22:00:00.000Z");
    expect(w19.end.toISOString()).toBe("2026-10-25T22:59:59.999Z");
    for (let i = 1; i < weeks.length; i++) expect(weeks[i].start.getTime()).toBe(weeks[i - 1].end.getTime() + 1);
    expect(civilDate(weeks[weeks.length - 1].start)).toEqual({ y: 2026, m: 11, d: 2 });
  });
});
