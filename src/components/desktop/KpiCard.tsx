import Link from "next/link";
import clsx from "clsx";
import { TrendBadge } from "./TrendBadge";

const CARD = "block min-w-0 rounded-[18px] bg-panel p-[18px]";

/** A key figure: label and trend on top, big value, one line of detail. */
export function KpiCard({
  label,
  value,
  detail,
  trend,
  href,
}: {
  label: string;
  value: string;
  detail?: string;
  trend?: number | null;
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-muted">{label}</span>
        <TrendBadge pct={trend ?? null} />
      </div>
      <div className="mt-2.5 truncate font-heading text-[28px] font-extrabold tabular-nums">{value}</div>
      {detail && <div className="mt-2.5 truncate text-[11px] text-muted">{detail}</div>}
    </>
  );
  if (!href) return <section className={CARD}>{body}</section>;
  return (
    <Link href={href} className={clsx(CARD, "transition-colors hover:bg-surface")}>
      {body}
    </Link>
  );
}
