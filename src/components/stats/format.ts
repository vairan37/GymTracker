// Display formatting shared by the stats pages (French, hard-coded for now).
// Dates are shown on a Paris wall clock, like the stats count them.
import { STATS_TIME_ZONE } from "@/lib/stats/calendar";

const number1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: STATS_TIME_ZONE });
const longDate = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: STATS_TIME_ZONE });
const dateTime = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: STATS_TIME_ZONE });
const relative = new Intl.RelativeTimeFormat("fr-FR", { numeric: "auto" });

export function formatLoad(kg: number | null, unit = "kg"): string {
  return kg == null ? "–" : `${number1.format(kg)} ${unit}`;
}

/** Tonnage: kilograms under a tonne, tonnes above. */
export function formatVolume(kg: number, unit = "kg"): string {
  if (unit === "kg" && kg >= 1000) return `${number1.format(kg / 1000)} t`;
  return `${integer.format(kg)} ${unit}`;
}

export function formatNumber(n: number): string {
  return number1.format(n);
}

export function formatShortDate(d: Date): string {
  return shortDate.format(d);
}

/** "Lun. 19 oct." — only the first letter capitalized. */
export function formatDayDate(d: Date): string {
  const text = longDate.format(d);
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatDateTime(d: Date): string {
  return dateTime.format(d);
}

/** "à l'instant", "il y a 5 minutes", "hier"… */
export function formatRelative(d: Date, now: Date): string {
  const seconds = Math.round((d.getTime() - now.getTime()) / 1000);
  if (Math.abs(seconds) < 60) return "à l'instant";
  const minutes = Math.round(seconds / 60);
  if (Math.abs(minutes) < 60) return relative.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return relative.format(hours, "hour");
  return relative.format(Math.round(hours / 24), "day");
}

const percent = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 0, signDisplay: "exceptZero" });

/** 0.125 → "+13 %". */
export function formatPercent(ratio: number): string {
  return percent.format(ratio);
}

/** Axis scale for tonnage: tonnes once the largest value reaches one. */
export function volumeAxis(max: number, unit = "kg"): { unit: string; format: (kg: number) => string } {
  if (unit === "kg" && max >= 1000) return { unit: "t", format: (kg) => number1.format(kg / 1000) };
  return { unit, format: (kg) => integer.format(kg) };
}

type StepLoad = { reps: number | null; weight: number | null; unilateral: boolean; repsRight: number | null; weightRight: number | null };

/**
 * A session's sets of one exercise as "séries × reps @ charge":
 * "3 × 8 @ 60 kg, 6 @ 65 kg". A drop set reads "8 @ 60 kg → 10 @ 45 kg",
 * a unilateral one "G 10 @ 12 kg / D 9 @ 10 kg"; no weight on a bodyweight
 * exercise reads "PDC" (poids du corps).
 */
export function describeSets(sets: readonly { steps: readonly StepLoad[] }[], unit = "kg", bodyweight = false): string {
  const one = (reps: number | null, weight: number | null) =>
    `${reps ?? "–"} @ ${weight == null ? (bodyweight ? "PDC" : "–") : formatLoad(weight, unit)}`;
  const step = (s: StepLoad) => (s.unilateral ? `G ${one(s.reps, s.weight)} / D ${one(s.repsRight, s.weightRight)}` : one(s.reps, s.weight));
  const texts = sets.map((set) => set.steps.map(step).join(" → "));
  const runs: { text: string; count: number }[] = [];
  for (const text of texts) {
    const last = runs[runs.length - 1];
    if (last?.text === text) last.count++;
    else runs.push({ text, count: 1 });
  }
  return runs.map((r) => (r.count > 1 ? `${r.count} × ${r.text}` : r.text)).join(", ");
}
