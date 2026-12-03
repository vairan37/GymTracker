// Figures of the desktop home dashboard, computed on the device from the stats snapshot.

import { filterRows, RADAR_ZONES, setsByZone, totalVolume, volumeByBucket } from "./aggregate";
import { addDays, civilDate, civilKey, startOfDayInstant, startOfWeekCivil } from "./calendar";
import type { StatRow } from "./dataset";
import type { MuscleZone } from "./muscles";
import { inRange, timeBuckets, type Bucket, type BucketUnit, type DateRange } from "./period";
import { volumeStatus } from "./simulation";

export type HeatLevel = "none" | "low" | "ok" | "high";

/** Heatmap shade of a week's sets: the simulation's 10/20 thresholds, and nothing for 0. */
export function heatLevel(sets: number): HeatLevel {
  return sets === 0 ? "none" : volumeStatus(sets);
}

export type ZoneWeeks = {
  weeks: { key: string; start: Date }[];
  zones: { key: MuscleZone; label: string; sets: number[] }[];
};

/** The last `weeks` Paris weeks (Monday to Sunday), oldest first, the one holding `today` last. */
export function lastWeeks(today: Date, weeks: number): { key: string; start: Date; range: DateRange }[] {
  const thisMonday = startOfWeekCivil(civilDate(today));
  return Array.from({ length: weeks }, (_, i) => {
    const monday = addDays(thisMonday, 7 * (i - weeks + 1));
    const start = startOfDayInstant(monday);
    const end = new Date(startOfDayInstant(addDays(monday, 7)).getTime() - 1);
    return { key: civilKey(monday), start, range: { start, end } };
  });
}

/** Main-muscle sets per zone (cardio left out) for each of the last `weeks` Paris weeks, oldest first. */
export function weeklySetsByZone(allRows: readonly StatRow[], today: Date, weeks = 8): ZoneWeeks {
  const spans = lastWeeks(today, weeks);
  const perWeek = spans.map((w) => setsByZone(filterRows(allRows, w.range)));
  return {
    weeks: spans.map(({ key, start }) => ({ key, start })),
    zones: RADAR_ZONES.map((z) => ({
      key: z.key,
      label: z.label,
      sets: perWeek.map((week) => week.find((s) => s.key === z.key)!.sets),
    })),
  };
}

export type VolumePoint = { key: string; label: string; current: number; previous: number | null };

/**
 * Volume per bucket of the period, with the period before laid over it.
 * The previous buckets are aligned from the end (last on last), as the two
 * periods have the same length but may not split into the same count.
 * Each side only counts its own period's days: an edge week bucket can
 * reach past the period, and those days belong to the other side.
 */
export function volumeVsPrevious(
  allRows: readonly StatRow[],
  range: DateRange,
  buckets: readonly Bucket[],
  unit: BucketUnit,
  previous: DateRange | null,
  firstDay: Date | null,
  bodyWeightKg: number | null
): VolumePoint[] {
  const current = volumeByBucket(filterRows(allRows, range), buckets, bodyWeightKg);
  const before = previous
    ? volumeByBucket(filterRows(allRows, previous), timeBuckets(previous, unit, firstDay), bodyWeightKg)
    : [];
  const shift = before.length - current.length;
  return current.map((c, i) => ({
    key: c.key,
    label: c.label,
    current: c.value,
    previous: previous ? (before[i + shift]?.value ?? null) : null,
  }));
}

export type PeriodTotals = { sessions: number; prevSessions: number | null; volume: number; prevVolume: number | null };

/** Sessions and volume of the period and of the one before (null for « tout »). */
export function periodTotals(
  allRows: readonly StatRow[],
  sessionDays: readonly Date[],
  range: DateRange,
  previous: DateRange | null,
  bodyWeightKg: number | null
): PeriodTotals {
  const count = (r: DateRange) => sessionDays.filter((d) => inRange(d, r)).length;
  return {
    sessions: count(range),
    prevSessions: previous ? count(previous) : null,
    volume: totalVolume(filterRows(allRows, range), bodyWeightKg),
    prevVolume: previous ? totalVolume(filterRows(allRows, previous), bodyWeightKg) : null,
  };
}
