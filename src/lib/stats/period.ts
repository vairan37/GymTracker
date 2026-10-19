import { isoDate, startOfWeek } from "./core";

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

export function parsePeriod(value: string | string[] | null | undefined): PeriodKey {
  const v = Array.isArray(value) ? value[0] : value;
  return PERIODS.some((p) => p.key === v) ? (v as PeriodKey) : DEFAULT_PERIOD;
}

/** Inclusive day range; `start` is null for "tout" (no lower bound). */
export type DateRange = { start: Date | null; end: Date };

function startOfDay(d: Date): Date {
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  return day;
}

function endOfDay(d: Date): Date {
  const day = new Date(d);
  day.setHours(23, 59, 59, 999);
  return day;
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(d.getDate() + days);
  return next;
}

/** The last `days` calendar days, today included. */
export function periodRange(period: PeriodKey, today: Date): DateRange {
  const days = PERIODS.find((p) => p.key === period)!.days;
  return { start: days == null ? null : startOfDay(addDays(today, 1 - days)), end: endOfDay(today) };
}

/** The range of the same length right before `period`; null for "tout". */
export function previousRange(period: PeriodKey, today: Date): DateRange | null {
  const days = PERIODS.find((p) => p.key === period)!.days;
  if (days == null) return null;
  const end = addDays(today, -days);
  return { start: startOfDay(addDays(end, 1 - days)), end: endOfDay(end) };
}

export function inRange(day: Date, range: DateRange): boolean {
  return (range.start == null || day >= range.start) && day <= range.end;
}

export type BucketUnit = "day" | "week" | "month";

/** "par jour" / "par semaine" / "par mois", for chart titles. */
export const BUCKET_UNIT_LABELS: Record<BucketUnit, string> = { day: "par jour", week: "par semaine", month: "par mois" };

export type Bucket = { key: string; start: Date; end: Date; label: string };

const dayLabel = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const monthLabel = new Intl.DateTimeFormat("fr-FR", { month: "short", year: "2-digit" });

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

/** Contiguous buckets covering the range, oldest first. Empty buckets are kept so charts show gaps. */
export function timeBuckets(range: DateRange, unit: BucketUnit, firstDay: Date | null): Bucket[] {
  const from = range.start ?? firstDay;
  if (!from || from > range.end) return [];
  const buckets: Bucket[] = [];
  let cursor =
    unit === "day" ? startOfDay(from) : unit === "week" ? startOfWeek(from) : new Date(from.getFullYear(), from.getMonth(), 1);
  while (cursor <= range.end) {
    const next =
      unit === "day" ? addDays(cursor, 1) : unit === "week" ? addDays(cursor, 7) : new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    buckets.push({
      key: isoDate(cursor),
      start: cursor,
      end: new Date(next.getTime() - 1),
      label: unit === "month" ? monthLabel.format(cursor) : dayLabel.format(cursor),
    });
    cursor = next;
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
