"use client";

import clsx from "clsx";
import { PERIODS } from "@/lib/stats";
import { usePeriod, withPeriod } from "./usePeriod";

/**
 * Switches `?periode=` in place. It goes through the History API rather
 * than a navigation: the stats are computed on the device, so changing the
 * period needs no server round trip — and works offline.
 */
export function PeriodSelector() {
  const period = usePeriod();
  return (
    <div role="group" aria-label="Période" className="flex shrink-0 justify-end gap-1">
      {PERIODS.map((p) => (
        <button
          key={p.key}
          type="button"
          aria-pressed={p.key === period}
          onClick={() => {
            const url = withPeriod(window.location.pathname + window.location.search, p.key);
            window.history.replaceState(null, "", url);
          }}
          className={clsx(
            "rounded-pill border px-3 py-1 text-xs font-semibold transition-colors",
            p.key === period ? "border-accent bg-accent-100 text-accent-700" : "border-border text-muted"
          )}
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
