/**
 * Calendar days in the stats' time zone. A session belongs to the day, the
 * week (Monday to Sunday) and the month it had on a Paris wall clock —
 * whatever zone the device or the server runs in. A set at 23:00 on a
 * Sunday stays in that week, including across daylight-saving changes.
 *
 * Calendar arithmetic is done on civil dates (year, month, day) in UTC,
 * which has no DST; only the conversion to and from instants uses the zone.
 */
export const STATS_TIME_ZONE = "Europe/Paris";

/** A wall-clock date: month 1–12. */
export type CivilDate = { y: number; m: number; d: number };

const formatters = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
      hourCycle: "h23",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

function wallClock(instant: Date, timeZone: string) {
  const parts: Record<string, number> = {};
  for (const p of partsFormatter(timeZone).formatToParts(instant)) {
    if (p.type !== "literal") parts[p.type] = Number(p.value);
  }
  return parts as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** The date a Paris wall clock shows at `instant`. */
export function civilDate(instant: Date, timeZone = STATS_TIME_ZONE): CivilDate {
  const w = wallClock(instant, timeZone);
  return { y: w.year, m: w.month, d: w.day };
}

function toUtc(c: CivilDate): Date {
  return new Date(Date.UTC(c.y, c.m - 1, c.d));
}

function fromUtc(d: Date): CivilDate {
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}

export function addDays(c: CivilDate, days: number): CivilDate {
  const d = toUtc(c);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtc(d);
}

export function addMonths(c: CivilDate, months: number): CivilDate {
  return fromUtc(new Date(Date.UTC(c.y, c.m - 1 + months, 1)));
}

/** 0 = Monday … 6 = Sunday. */
export function weekday(c: CivilDate): number {
  return (toUtc(c).getUTCDay() + 6) % 7;
}

export function startOfWeekCivil(c: CivilDate): CivilDate {
  return addDays(c, -weekday(c));
}

export function startOfMonthCivil(c: CivilDate): CivilDate {
  return { y: c.y, m: c.m, d: 1 };
}

/** "2026-10-19". */
export function civilKey(c: CivilDate): string {
  return `${c.y}-${String(c.m).padStart(2, "0")}-${String(c.d).padStart(2, "0")}`;
}

/** Offset of the zone from UTC at `instant`, in ms (Paris: +1 h in winter, +2 h in summer). */
function zoneOffset(instant: Date, timeZone: string): number {
  const w = wallClock(instant, timeZone);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The instant midnight starts `c` in the zone. */
export function startOfDayInstant(c: CivilDate, timeZone = STATS_TIME_ZONE): Date {
  const guess = Date.UTC(c.y, c.m - 1, c.d);
  // Two passes: the offset at the guess can differ from the one at the result around a DST change.
  const first = guess - zoneOffset(new Date(guess), timeZone);
  return new Date(guess - zoneOffset(new Date(first), timeZone));
}

/** Monday of the week holding `instant`, as a key: the bucket key of a weekly chart. */
export function weekKeyOf(instant: Date, timeZone = STATS_TIME_ZONE): string {
  return civilKey(startOfWeekCivil(civilDate(instant, timeZone)));
}

export function dayKeyOf(instant: Date, timeZone = STATS_TIME_ZONE): string {
  return civilKey(civilDate(instant, timeZone));
}
