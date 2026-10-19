"use client";

import { ChevronRight } from "lucide-react";
import clsx from "clsx";
import { StatsLink } from "../StatsLink";
import { ChartFrame } from "./ChartFrame";
import { chartColor } from "./series";

export type RankedItem = {
  key: string;
  label: string;
  value: number;
  /** Shown at the end of the row ("12 séries", "40 %"). */
  valueLabel: string;
  /** Unabbreviated value for screen readers, when valueLabel is shortened. */
  spokenValue?: string;
  href: string;
};

/**
 * A horizontal bar ranking where every row is a link — HTML rather than an
 * SVG chart, so each row is a real, focusable link with its label and value
 * as text. Bars are scaled to the largest value.
 */
export function RankedBars({
  title,
  summary,
  items,
  emptyMessage,
  isEmpty = items.every((i) => i.value === 0),
}: {
  title: string;
  summary: string;
  items: RankedItem[];
  emptyMessage?: string;
  isEmpty?: boolean;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ChartFrame title={title} summary={summary} isEmpty={isEmpty} emptyMessage={emptyMessage} interactive>
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.key}>
            <StatsLink
              href={item.href}
              aria-label={`${item.label} : ${item.spokenValue ?? item.valueLabel}`}
              className="group grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_4.5rem_1rem] items-center gap-2 rounded-sm py-1.5 text-sm active:bg-surface"
            >
              <span className={clsx("truncate capitalize", item.value === 0 && "text-muted")}>{item.label}</span>
              <span aria-hidden className="h-3 overflow-hidden rounded-r-[4px] bg-neutral-200">
                <span
                  className="block h-full rounded-r-[4px]"
                  style={{ width: `${(item.value / max) * 100}%`, background: chartColor(1) }}
                />
              </span>
              <span className="whitespace-nowrap text-right font-mono text-xs tabular-nums text-muted">{item.valueLabel}</span>
              <ChevronRight aria-hidden className="h-4 w-4 text-muted" />
            </StatsLink>
          </li>
        ))}
      </ul>
    </ChartFrame>
  );
}
