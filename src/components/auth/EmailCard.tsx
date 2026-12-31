import type { ReactNode } from "react";

/** The frame of the two confirmation screens: an icon, a title, the content, centred. */
export function EmailCard({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[calc(100dvh-8rem)] w-full max-w-sm flex-col justify-center px-4 py-8 lg:min-h-[calc(100dvh-4rem)]">
      <div className="lg:rounded-[24px] lg:border lg:border-border lg:bg-surface lg:p-8">
        <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-full bg-accent-100 text-accent-700">
          {icon}
        </span>
        <h1 className="mt-5 font-heading text-xl font-bold">{title}</h1>
        {children}
      </div>
    </div>
  );
}

export const PRIMARY_BUTTON =
  "w-full rounded-full bg-accent py-3 font-medium text-accent-foreground tabular-nums disabled:opacity-50";
