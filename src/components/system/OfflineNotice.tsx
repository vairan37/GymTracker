import { CloudOff } from "lucide-react";

/** For the screens that still write online (template editor, new workout): why their buttons are greyed out. */
export function OfflineNotice({ children = "Hors ligne : la modification demande une connexion." }: { children?: React.ReactNode }) {
  return (
    <p className="mt-3 flex items-center gap-2 rounded-lg bg-amber-500/15 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
      <CloudOff aria-hidden className="h-4 w-4 shrink-0" />
      {children}
    </p>
  );
}
