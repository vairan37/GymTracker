import { describe, expect, it } from "vitest";
import { heatLevel, periodTotals, volumeVsPrevious, weeklySetsByZone } from "./home";
import { filterRows, firstDayOf, totalVolume } from "./aggregate";
import { toStatRows } from "./dataset";
import { bucketUnitFor, periodRange, previousRange, timeBuckets } from "./period";
import { dataset, set } from "@/test/statsFixtures";

const day = (d: number, m = 10) => `2026-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}T18:00:00+02:00`;
const today = new Date("2026-10-19T20:00:00+02:00"); // Monday 19 Oct is the start of its week

/** Same fixture as aggregate.test.ts. */
const ds = dataset(
  {
    w1: { day: day(5), exercises: ["bench", "curl"] },
    w2: { day: day(7), exercises: ["bench", "pullup"] },
    w3: { day: day(12), exercises: ["bench", "curl"] },
    w4: { day: day(19), exercises: ["curl"] },
  },
  [
    set({ we: "w1:bench", n: 1, w: 60, r: 8 }),
    set({ we: "w1:bench", n: 2, w: 70, r: 5 }),
    set({ we: "w1:curl", n: 1, w: 12, r: 10, right: [10, 10] }),
    set({ we: "w2:bench", n: 1, w: 72.5, r: 3 }),
    set({ we: "w2:bench", n: 2, w: 60, r: 8, type: "drop" }),
    set({ we: "w2:bench", n: 2, w: 45, r: 10, drop: 1 }),
    set({ we: "w2:pullup", n: 1, w: null, r: 8 }),
    set({ we: "w3:bench", n: 1, w: 70, r: 6 }),
    set({ we: "w3:curl", n: 1, w: 14, r: 8, right: [12, 8] }),
    set({ we: "w4:curl", n: 1, w: 30, r: 8 }),
  ],
  { bodyWeightKg: 80 }
);
const rows = toStatRows(ds);
const bw = 80;

describe("heatLevel", () => {
  it("maps the simulation thresholds", () => {
    expect([0, 1, 9, 10, 20, 21].map(heatLevel)).toEqual(["none", "low", "low", "ok", "ok", "high"]);
  });
});

describe("weeklySetsByZone", () => {
  it("counts main-muscle sets per Paris week, oldest first", () => {
    const { weeks, zones } = weeklySetsByZone(rows, today, 3);
    expect(weeks.map((w) => w.key)).toEqual(["2026-10-05", "2026-10-12", "2026-10-19"]);
    expect(zones.map((z) => z.label)).toEqual(["Pecs", "Dos", "Épaules", "Bras", "Abdos", "Jambes"]);
    const of = (k: string) => zones.find((z) => z.key === k)!.sets;
    expect(of("pecs")).toEqual([4, 1, 0]); // w1 2 + w2 2 (drop set counted once) ; w3 1
    expect(of("dos")).toEqual([1, 0, 0]);
    expect(of("bras")).toEqual([1, 1, 1]);
  });

  it("puts a late Sunday session (Paris) in its own week", () => {
    const sunday = dataset(
      { s: { day: "2026-10-18T23:30:00+02:00", exercises: ["bench"] } },
      [set({ we: "s:bench", n: 1, w: 60, r: 8 })]
    );
    const { zones } = weeklySetsByZone(toStatRows(sunday), today, 2);
    expect(zones.find((z) => z.key === "pecs")!.sets).toEqual([1, 0]);
  });

  it("is all zeros without sessions", () => {
    const { weeks, zones } = weeklySetsByZone([], today);
    expect(weeks).toHaveLength(8);
    expect(zones.every((z) => z.sets.every((n) => n === 0))).toBe(true);
  });
});

describe("periodTotals", () => {
  const sessionDays = Object.values(ds.sessions).map((s) => new Date(s.day));

  it("compares the period with the one before", () => {
    expect(periodTotals(rows, sessionDays, periodRange("7j", today), previousRange("7j", today), bw)).toEqual({
      sessions: 1,
      prevSessions: 2,
      volume: 240,
      prevVolume: 2415.5,
    });
  });

  it("has no previous figures for « tout »", () => {
    const t = periodTotals(rows, sessionDays, periodRange("tout", today), null, bw);
    expect(t.sessions).toBe(4);
    expect(t.prevSessions).toBeNull();
    expect(t.prevVolume).toBeNull();
  });

  it("is zero for a new account", () => {
    expect(periodTotals([], [], periodRange("30j", today), previousRange("30j", today), bw)).toEqual({
      sessions: 0,
      prevSessions: 0,
      volume: 0,
      prevVolume: 0,
    });
  });
});

describe("volumeVsPrevious", () => {
  const range = periodRange("7j", today);
  const first = firstDayOf(rows);
  const unit = bucketUnitFor(range, first);
  const buckets = timeBuckets(range, unit, first);

  it("aligns the previous period on the current one, from the end", () => {
    const points = volumeVsPrevious(rows, range, buckets, unit, previousRange("7j", today), first, bw);
    expect(points).toHaveLength(buckets.length);
    expect(points.at(-1)).toMatchObject({ current: 240, previous: 628 }); // 19 Oct vs 12 Oct
    expect(points.reduce((s, p) => s + (p.previous ?? 0), 0)).toBe(2415.5);
  });

  it("has no previous line for « tout »", () => {
    const points = volumeVsPrevious(rows, range, buckets, unit, null, first, bw);
    expect(points.every((p) => p.previous === null)).toBe(true);
  });

  it("leaves out the days of a partial edge week that fall outside each period", () => {
    // Thu 8 → Mon 19 Oct: the first week bucket starts Mon 5 Oct, holding w1 and w2 of the period before.
    const cut = { start: new Date("2026-10-08T00:00:00+02:00"), end: range.end };
    const before = { start: new Date("2026-09-26T00:00:00+02:00"), end: new Date("2026-10-07T23:59:59.999+02:00") };
    const weekly = timeBuckets(cut, "week", first);
    const points = volumeVsPrevious(rows, cut, weekly, "week", before, first, bw);
    expect(points.reduce((s, p) => s + p.current, 0)).toBe(totalVolume(filterRows(rows, cut), bw));
    expect(points.reduce((s, p) => s + (p.previous ?? 0), 0)).toBe(totalVolume(filterRows(rows, before), bw));
  });
});
