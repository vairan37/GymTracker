import { ChevronRight } from "lucide-react";
import clsx from "clsx";
import { StatsLink } from "./StatsLink";

/** A titled block; the whole card links to `href` when given. */
export function StatCard({
  title,
  href,
  linkLabel,
  className,
  children,
}: {
  title: string;
  href?: string;
  /** Accessible name of the link, when the title alone isn't explicit enough. */
  linkLabel?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-heading font-bold uppercase tracking-wide text-muted">{title}</h2>
        {href && <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted" />}
      </div>
      <div className="mt-2">{children}</div>
    </>
  );
  const classes = clsx("block rounded-lg border border-border bg-background p-4", className);
  if (!href) return <section className={classes}>{body}</section>;
  return (
    <StatsLink href={href} aria-label={linkLabel} className={clsx(classes, "transition-colors active:bg-surface")}>
      {body}
    </StatsLink>
  );
}
