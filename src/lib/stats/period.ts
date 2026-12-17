import {
  STATS_TIME_ZONE,
  addDays,
  addMonths,
  civilDate,
  civilKey,
  startOfDayInstant,
  startOfMonthCivil,
  startOfWeekCivil,
  type CivilDate,
} from "./calendar";

/** The period selector's choices, as they appear in `?periode=`. */
export const PERIODS = [
  { key: "7j", label: "7j", days: 7 },
  { key: "30j", label: "30j", days: 30 },
  { key: "3m", label: "3 mois", days: 91 },
  { key: "tout", label: "Tout", days: null },
] as const;

export type PeriodKey = (typeof PERIODS)[number]["key"];
export const DEFAULT_PERIOD: PeriodKey = "30j";
export const PERIOD_PARAM = "periode";

/** Whether a search param value is one of the period keys. */
export function isPeriodKey(value: string | null | undefined): value is PeriodKey {
  return PERIODS.some((p) => p.key === value);
}

export function parsePeriod(value: string | string[] | null | undefined): PeriodKey {
  const v = Array.isArray(value) ? value[0] : value;
  return isPeriodKey(v) ? v : DEFAULT_PERIOD;
}

/**
 * Inclusive range of instants, bounded on Paris midnights (see calendar.ts);
 * `start` is null for "tout" (no lower bound).
 */
export type DateRange = { start: Date | null; end: Date };

/** The instant just before the next day starts: the inclusive end of `c`. */
function endOfDayInstant(c: CivilDate): Date {
  return new Date(startOfDayInstant(addDays(c, 1)).getTime() - 1);
}

/** The last `days` calendar days (Paris), today included. */
export function periodRange(period: PeriodKey, today: Date): DateRange {
  const days = PERIODS.find((p) => p.key === period)!.days;
  const day = civilDate(today);
  return { start: days == null ? null : startOfDayInstant(addDays(day, 1 - days)), end: endOfDayInstant(day) };
}

/** The range of the same length right before `period`; null for "tout". */
export function previousRange(period: PeriodKey, today: Date): DateRange | null {
  const days = PERIODS.find((p) => p.key === period)!.days;
  if (days == null) return null;
  const last = addDays(civilDate(today), -days);
  return { start: startOfDayInstant(addDays(last, 1 - days)), end: endOfDayInstant(last) };
}

export function inRange(day: Date, range: DateRange): boolean {
  return (range.start == null || day >= range.start) && day <= range.end;
}

export type BucketUnit = "day" | "week" | "month";

/** "par jour" / "par semaine" / "par mois", for chart titles. */
export const BUCKET_UNIT_LABELS: Record<BucketUnit, string> = { day: "par jour", week: "par semaine", month: "par mois" };

export type Bucket = { key: string; start: Date; end: Date; label: string };

const dayLabel = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: STATS_TIME_ZONE });
const monthLabel = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit", timeZone: STATS_TIME_ZONE });

/**
 * Chart granularity for a range: days for a week, weeks up to ~6 months,
 * months beyond. `firstDay` bounds an open "tout" range (the first logged
 * session), and defaults to the range end when there is no data.
 */
export function bucketUnitFor(range: DateRange, firstDay: Date | null): BucketUnit {
  const start = range.start ?? firstDay ?? range.end;
  const days = (range.end.getTime() - start.getTime()) / 86_400_000;
  if (days <= 8) return "day";
  if (days <= 190) return "week";
  return "month";
}

/**
 * Contiguous buckets covering the range, oldest first: Paris days, weeks
 * starting on Monday, or months. Keys are the first day ("2026-10-19").
 * Empty buckets are kept so charts show gaps.
 */
export function timeBuckets(range: DateRange, unit: BucketUnit, firstDay: Date | null): Bucket[] {
  const from = range.start ?? firstDay;
  if (!from || from > range.end) return [];
  const first = civilDate(from);
  let cursor = unit === "day" ? first : unit === "week" ? startOfWeekCivil(first) : startOfMonthCivil(first);
  const buckets: Bucket[] = [];
  let start = startOfDayInstant(cursor);
  while (start <= range.end) {
    const next = unit === "day" ? addDays(cursor, 1) : unit === "week" ? addDays(cursor, 7) : addMonths(cursor, 1);
    const nextStart = startOfDayInstant(next);
    buckets.push({
      key: civilKey(cursor),
      start,
      end: new Date(nextStart.getTime() - 1),
      label: unit === "month" ? monthLabel.format(start) : dayLabel.format(start),
    });
    cursor = next;
    start = nextStart;
  }
  return buckets;
}

/** Index of the bucket holding `day`, or -1. Buckets are sorted and contiguous. */
export function bucketIndexOf(buckets: readonly Bucket[], day: Date): number {
  if (buckets.length === 0 || day < buckets[0].start || day > buckets[buckets.length - 1].end) return -1;
  let lo = 0;
  let hi = buckets.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (buckets[mid].start <= day) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Number of weeks a range spans (at least 1), for per-week frequencies. */
export function weeksIn(range: DateRange, firstDay: Date | null): number {
  const start = range.start ?? firstDay ?? range.end;
  return Math.max(1, (range.end.getTime() - start.getTime()) / (7 * 86_400_000));
}
