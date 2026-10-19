"use client";

import { useSearchParams } from "next/navigation";
import { DEFAULT_PERIOD, PERIOD_PARAM, parsePeriod, type PeriodKey } from "@/lib/stats";

/** The period in the URL (`?periode=`), 30j by default. */
export function usePeriod(): PeriodKey {
  return parsePeriod(useSearchParams().get(PERIOD_PARAM));
}

/** `href` carrying the period, so it survives navigation between stats pages. The default stays implicit. */
export function withPeriod(href: string, period: PeriodKey): string {
  const [path, query = ""] = href.split("?");
  const params = new URLSearchParams(query);
  if (period === DEFAULT_PERIOD) params.delete(PERIOD_PARAM);
  else params.set(PERIOD_PARAM, period);
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}
