import clsx from "clsx";
import { StatsLink } from "./StatsLink";

/**
 * One headline number in a row of three, with a small caption. With `href`
 * the whole figure is one link.
 */
export function KeyFigure({ label, value, detail, href }: { label: string; value: string; detail?: string; href?: string }) {
  const body = (
    <>
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-1 font-heading text-lg font-extrabold leading-tight">{value}</p>
      {detail && <p className="mt-0.5 text-[10px] text-muted">{detail}</p>}
    </>
  );
  const classes = "block rounded-lg border border-border p-3";
  if (!href) return <div className={classes}>{body}</div>;
  return (
    <StatsLink href={href} className={clsx(classes, "transition-colors active:bg-surface")}>
      {body}
    </StatsLink>
  );
}
