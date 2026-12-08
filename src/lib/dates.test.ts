import { describe, expect, it } from "vitest";
import { activityGridWeeks, civilKey, formatDaysAgo, formatDaysAgoShort, formatParisDate, parisTodayIso, weekStrip } from "./dates";
import { spreadMonthLabels } from "./dates";

// The suite runs with TZ=UTC, like the server on Vercel.
const paris = (iso: string, offset = "+02:00") => new Date(`${iso}${offset}`);

describe("parisTodayIso — the new workout's default date", () => {
  it("is today in Paris between midnight and 2 a.m., not the UTC date (yesterday)", () => {
    // Monday 19 Oct, 00:30 and 01:59 in Paris = Sunday 22:30 / 23:59 UTC.
    expect(parisTodayIso(paris("2026-10-19T00:30:00"))).toBe("2026-10-19");
    expect(parisTodayIso(paris("2026-10-19T01:59:00"))).toBe("2026-10-19");
    expect(paris("2026-10-19T00:30:00").toISOString().slice(0, 10)).toBe("2026-10-18"); // the old default
  });

  it("holds in winter time (UTC+1)", () => {
    expect(parisTodayIso(paris("2026-11-03T00:15:00", "+01:00"))).toBe("2026-11-03");
  });
});

describe("weekStrip — the home page's « Cette semaine »", () => {
  it("at Monday 00:30 in Paris, shows the new week with Monday as today", () => {
    const strip = weekStrip([paris("2026-10-19T00:20:00"), paris("2026-10-18T23:00:00")], paris("2026-10-19T00:30:00"));
    expect(strip.map((d) => d.key)).toEqual([
      "2026-10-19",
      "2026-10-20",
      "2026-10-21",
      "2026-10-22",
      "2026-10-23",
      "2026-10-24",
      "2026-10-25",
    ]);
    expect(strip[0]).toEqual({ key: "2026-10-19", num: 19, isToday: true, has: true });
    // The Sunday 23:00 session belongs to the previous week: not in this strip.
    expect(strip.filter((d) => d.has)).toHaveLength(1);
  });

  it("at Sunday 23:30 in Paris, still shows the week ending today", () => {
    const strip = weekStrip([paris("2026-10-18T23:00:00")], paris("2026-10-18T23:30:00"));
    expect(strip[0].key).toBe("2026-10-12");
    expect(strip[6]).toEqual({ key: "2026-10-18", num: 18, isToday: true, has: true });
  });
});

describe("activityGridWeeks — the account's activity grid", () => {
  it("ends with the Paris week holding today, Monday first", () => {
    const weeks = activityGridWeeks(paris("2026-10-19T00:30:00"), 52);
    expect(weeks).toHaveLength(52);
    expect(civilKey(weeks[51][0])).toBe("2026-10-19");
    expect(civilKey(weeks[0][0])).toBe("2025-10-27");
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });
});

describe("formatParisDate", () => {
  it("formats on a Paris wall clock, the same on any machine", () => {
    expect(formatParisDate(paris("2026-10-19T00:30:00"), { day: "numeric", month: "long", year: "numeric" })).toBe("19 octobre 2026");
  });
});

describe("formatDaysAgo", () => {
  const now = new Date("2026-12-03T10:00:00+01:00");
  it("counts Paris calendar days", () => {
    expect(formatDaysAgo(undefined, now)).toBe("jamais");
    expect(formatDaysAgo(new Date("2026-12-03T07:00:00+01:00"), now)).toBe("aujourd'hui");
    expect(formatDaysAgo(new Date("2026-12-02T23:30:00+01:00"), now)).toBe("hier");
    expect(formatDaysAgo(new Date("2026-11-30T18:00:00+01:00"), now)).toBe("il y a 3 j");
  });
});

describe("formatDaysAgoShort — the template cards' « Dernière »", () => {
  it("is short enough for a mini figure", () => {
    const now = new Date("2026-12-03T10:00:00Z");
    expect(formatDaysAgoShort(undefined, now)).toBe("jamais");
    expect(formatDaysAgoShort(new Date("2026-12-03T06:00:00Z"), now)).toBe("auj.");
    expect(formatDaysAgoShort(new Date("2026-12-02T20:00:00Z"), now)).toBe("hier");
    expect(formatDaysAgoShort(new Date("2026-11-30T12:00:00Z"), now)).toBe("3 j");
  });
});

describe("spreadMonthLabels — desktop activity grid", () => {
  it("drops the first column's month when the next month starts within 2 columns", () => {
    const labels = [{ key: 0, label: "déc." }, { key: 1, label: "janv." }, { key: 2, label: "" }];
    expect(spreadMonthLabels(labels).map((l) => l.label)).toEqual(["", "janv.", ""]);
  });
  it("keeps the first column's month when there is room", () => {
    const labels = [{ key: 0, label: "déc." }, { key: 1, label: "" }, { key: 2, label: "" }, { key: 3, label: "janv." }];
    expect(spreadMonthLabels(labels).map((l) => l.label)).toEqual(["déc.", "", "", "janv."]);
  });
});
