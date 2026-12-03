"use client";

import { useId } from "react";
import clsx from "clsx";
import { EmptyState } from "../EmptyState";

/**
 * Title + accessible summary + empty state around a chart. The chart itself
 * is hidden from assistive tech behind `summary`, which must say what the
 * data shows ("Volume en hausse de 12 % sur 30 jours…").
 */
export function ChartFrame({
  title,
  summary,
  isEmpty,
  emptyMessage,
  mini = false,
  interactive = false,
  hideTitle = false,
  className,
  children,
}: {
  title: string;
  summary: string;
  isEmpty: boolean;
  emptyMessage?: string;
  /**
   * Dashboard size: no visible title (the card has one), compact empty
   * state, and the chart is never focusable (the card is the link).
   */
  mini?: boolean;
  /** Children hold links or controls: keep them reachable, give the summary as text. */
  interactive?: boolean;
  /** The surrounding card already shows the title: keep it for screen readers only. */
  hideTitle?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const titleId = useId();
  return (
    <figure aria-labelledby={titleId} className={clsx("m-0", className)}>
      <figcaption id={titleId} className={mini || hideTitle ? "sr-only" : "mb-2 text-sm font-semibold"}>
        {title}
      </figcaption>
      {isEmpty ? (
        <EmptyState compact={mini} message={emptyMessage} />
      ) : interactive ? (
        <div>
          <p className="sr-only">{summary}</p>
          {children}
        </div>
      ) : (
        <div role="img" aria-label={summary}>
          {children}
        </div>
      )}
    </figure>
  );
}

/** True when there is no row, or every series is zero/null on every row — nothing worth plotting. */
export function hasNoData(data: readonly Record<string, unknown>[], keys: readonly string[]): boolean {
  return !data.some((d) => keys.some((k) => typeof d[k] === "number" && d[k] !== 0));
}
