import {
  STATS_TIME_ZONE,
  addDays,
  civilDate,
  civilKey,
  dayKeyOf,
  startOfDayInstant,
  startOfWeekCivil,
  type CivilDate,
} from "@/lib/stats/calendar";

/**
 * Dates as the user lives them: on a Paris wall clock, wherever the code
 * runs. The server is in UTC (Vercel) and the browser in the device's zone,
 * so anything rendered on both — or computed on the server — goes through
 * here, which also keeps server and browser renders identical (no
 * hydration mismatch around midnight).
 */
export const APP_TIME_ZONE = STATS_TIME_ZONE;

const formatters = new Map<string, Intl.DateTimeFormat>();

/** `Intl.DateTimeFormat("fr-FR", options)` in Europe/Paris, cached. */
export function parisDateFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options);
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: APP_TIME_ZONE });
    formatters.set(key, f);
  }
  return f;
}

export function formatParisDate(date: Date, options: Intl.DateTimeFormatOptions): string {
  return parisDateFormat(options).format(date);
}

/** Today in Paris as "YYYY-MM-DD" — the value of a date input. */
export function parisTodayIso(now: Date = new Date()): string {
  return dayKeyOf(now);
}

/** The Paris calendar day as an instant to format (its midnight in Paris). */
export function civilDayInstant(c: CivilDate): Date {
  return startOfDayInstant(c);
}

/** "jamais", "aujourd'hui", "hier", "il y a 3 j" — in Paris calendar days. */
export function formatDaysAgo(day: Date | undefined, now: Date): string {
  if (!day) return "jamais";
  const ms = (c: CivilDate) => Date.UTC(c.y, c.m - 1, c.d);
  const days = Math.round((ms(civilDate(now)) - ms(civilDate(day))) / 86_400_000);
  if (days <= 0) return "aujourd'hui";
  if (days === 1) return "hier";
  return `il y a ${days} j`;
}

/** `formatDaysAgo` for a mini figure: « auj. », « hier », « 3 j », « jamais ». */
export function formatDaysAgoShort(day: Date | undefined, now: Date): string {
  const long = formatDaysAgo(day, now);
  if (long === "aujourd'hui") return "auj.";
  return long.replace(/^il y a /, "");
}

export type WeekStripDay = { key: string; num: number; isToday: boolean; has: boolean };

/** Monday to Sunday of the current Paris week, flagging today and the days with a session. */
export function weekStrip(sessionDays: readonly Date[], now: Date): WeekStripDay[] {
  const today = civilDate(now);
  const todayKey = civilKey(today);
  const monday = startOfWeekCivil(today);
  const withSession = new Set(sessionDays.map((d) => dayKeyOf(d)));
  return Array.from({ length: 7 }, (_, i) => {
    const day = addDays(monday, i);
    const key = civilKey(day);
    return { key, num: day.d, isToday: key === todayKey, has: withSession.has(key) };
  });
}

/**
 * The activity grid's columns: `weeks` full Paris weeks (Monday first),
 * the last one holding today.
 */
export function activityGridWeeks(now: Date, weeks: number): CivilDate[][] {
  const lastMonday = startOfWeekCivil(civilDate(now));
  const first = addDays(lastMonday, -(weeks - 1) * 7);
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(first, w * 7 + d)));
}

/**
 * Month labels over the desktop activity grid, where a column is too narrow
 * for a label: the first column's month is dropped when the next month's
 * label starts within two columns, so they never overlap.
 */
export function spreadMonthLabels<T extends { label: string }>(labels: readonly T[]): T[] {
  const crowded = labels.slice(1, 3).some((l) => l.label);
  return labels.map((l, i) => (i === 0 && crowded ? { ...l, label: "" } : l));
}

export { addDays, civilDate, civilKey, dayKeyOf, type CivilDate };
