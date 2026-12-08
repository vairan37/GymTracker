"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import clsx from "clsx";
import { Check, CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import { pendingCount, syncNow, syncStatus } from "@/lib/offline/sync";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";

const HIDDEN_ON = ["/login", "/signup", "/privacy"];

/**
 * Small pill at the top of the screen: offline, edits waiting for the
 * server, sync failing or session expired. Says « Synchronisé » for a
 * moment when the waiting edits are through, and stays out of sight
 * otherwise.
 */
export function SyncIndicator() {
  const pathname = usePathname();
  const online = useOnlineStatus();
  const { state } = useSyncExternalStore(syncStatus.subscribe, syncStatus.get, syncStatus.getServer);
  const pending = useLiveQuery(() => pendingCount(), [], 0);

  // « Synchronisé » for 2.5 s once the pending edits have gone through.
  const [justSynced, setJustSynced] = useState(false);
  const hadPending = useRef(false);
  useEffect(() => {
    if (pending > 0) {
      hadPending.current = true;
      return;
    }
    if (!hadPending.current || !online || state !== "idle") return;
    hadPending.current = false;
    setJustSynced(true);
    const id = setTimeout(() => setJustSynced(false), 2500);
    return () => clearTimeout(id);
  }, [pending, online, state]);

  if (HIDDEN_ON.includes(pathname)) return null;

  const waiting = pending > 0 ? `${pending} en attente` : null;
  let content: React.ReactNode = null;
  let tone = "bg-surface text-muted";
  if (!online) {
    content = (
      <>
        <CloudOff aria-hidden className="h-3.5 w-3.5" />
        Hors ligne{waiting && ` · ${waiting}`}
      </>
    );
    tone = "bg-amber-500/15 text-amber-700 dark:text-amber-400";
  } else if (state === "unauthorized") {
    content = (
      <a href="/login" className="inline-flex items-center gap-1.5">
        <TriangleAlert aria-hidden className="h-3.5 w-3.5" />
        Session expirée · se reconnecter
      </a>
    );
    tone = "bg-amber-500/15 text-amber-700 dark:text-amber-400";
  } else if (state === "error" && pending > 0) {
    content = (
      <button type="button" onClick={() => void syncNow()} className="inline-flex items-center gap-1.5">
        <TriangleAlert aria-hidden className="h-3.5 w-3.5" />
        Synchro en échec · réessayer
      </button>
    );
    tone = "bg-red-500/10 text-red-600";
  } else if (pending > 0) {
    content = (
      <>
        <RefreshCw aria-hidden className={clsx("h-3.5 w-3.5", state === "syncing" && "animate-spin")} />
        {waiting}
      </>
    );
    tone = "bg-accent/10 text-accent";
  } else if (justSynced) {
    content = (
      <>
        <Check aria-hidden className="h-3.5 w-3.5" />
        Synchronisé
      </>
    );
  }

  if (!content) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+6px)] z-50 flex justify-center"
    >
      <div
        className={clsx(
          "pointer-events-auto inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-xs font-medium shadow-sm backdrop-blur",
          tone
        )}
      >
        {content}
      </div>
    </div>
  );
}
