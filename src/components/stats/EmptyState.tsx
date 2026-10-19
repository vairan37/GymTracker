import { ChartNoAxesColumn, type LucideIcon } from "lucide-react";
import clsx from "clsx";

export const FIRST_SESSION_MESSAGE = "Fais ta première séance pour voir tes stats";

/** Stands in for a chart or a list with nothing to show — never an empty chart. */
export function EmptyState({
  message = FIRST_SESSION_MESSAGE,
  detail,
  icon: Icon = ChartNoAxesColumn,
  action,
  compact = false,
}: {
  message?: string;
  detail?: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
  /** Smaller, for a mini chart inside a card. */
  compact?: boolean;
}) {
  return (
    <div
      role="status"
      className={clsx(
        "flex flex-col items-center justify-center text-center text-muted",
        compact ? "gap-1 py-4" : "gap-2 rounded-lg border border-dashed border-border px-4 py-8"
      )}
    >
      <Icon aria-hidden className={compact ? "h-5 w-5" : "h-8 w-8"} />
      <p className={clsx("font-medium", compact ? "text-xs" : "text-sm text-foreground")}>{message}</p>
      {detail && <p className="text-xs">{detail}</p>}
      {action}
    </div>
  );
}
