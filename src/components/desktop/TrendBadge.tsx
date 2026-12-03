import clsx from "clsx";
import { formatTrend } from "@/lib/trend";

/** Change against the previous period; nothing when there is none to compare with. */
export function TrendBadge({ pct }: { pct: number | null }) {
  if (pct == null) return null;
  const { text, direction } = formatTrend(pct);
  return (
    <span
      className={clsx(
        "shrink-0 rounded-lg bg-surface px-2 py-0.5 text-[11px] font-semibold tabular-nums",
        // Chart greens and pinks follow the theme preset (forced light/dark included).
        direction === "up" && "text-[var(--chart-3)]",
        direction === "down" && "text-[var(--chart-5)]",
        direction === "flat" && "text-muted"
      )}
    >
      {text}
    </span>
  );
}
