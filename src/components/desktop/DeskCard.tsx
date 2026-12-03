import clsx from "clsx";

/** A desktop panel card: optional title with a muted aside on its right. */
export function DeskCard({
  title,
  aside,
  className,
  children,
}: {
  title?: string;
  aside?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={clsx("min-w-0 rounded-[18px] bg-panel p-[18px]", className)}>
      {(title || aside) && (
        <div className="flex items-center justify-between gap-2">
          {title && <h2 className="text-sm font-semibold">{title}</h2>}
          {aside && <div className="text-xs text-muted">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
