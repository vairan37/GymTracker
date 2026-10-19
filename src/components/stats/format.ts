// Display formatting shared by the stats pages (French, hard-coded for now).

const number1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short" });
const dateTime = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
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
