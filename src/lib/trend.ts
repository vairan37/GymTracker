/**
 * Change of a figure against the previous period, in whole percent.
 * Null when there is nothing to compare with: no previous period ("Tout")
 * or a previous value of zero (a percentage from zero means nothing).
 */
export function trendPercent(current: number, previous: number | null): number | null {
  if (previous == null || previous === 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export type TrendDirection = "up" | "down" | "flat";

/** "↗ +12 %", "↘ −3 %" (true minus sign), "→ 0 %", with the narrow space Intl fr-FR uses. */
export function formatTrend(pct: number): { text: string; direction: TrendDirection } {
  if (pct > 0) return { text: `↗ +${pct} %`, direction: "up" };
  if (pct < 0) return { text: `↘ −${Math.abs(pct)} %`, direction: "down" };
  return { text: "→ 0 %", direction: "flat" };
}
