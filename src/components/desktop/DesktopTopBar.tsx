import { UserAvatar } from "./UserAvatar";

/** A desktop page header: title and subtitle on the left, the page's actions then the avatar on the right. */
export function DesktopTopBar({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="flex items-center gap-3">
      <div className="min-w-0">
        <h1 className="truncate font-heading text-[22px] font-bold">{title}</h1>
        {subtitle && <div className="text-[13px] text-muted">{subtitle}</div>}
      </div>
      <div className="flex-1" />
      {actions}
      <UserAvatar />
    </header>
  );
}
