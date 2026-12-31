"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import clsx from "clsx";
import { Check, CloudOff, RefreshCw, TriangleAlert } from "lucide-react";
import { pendingCount, syncNow, syncStatus } from "@/lib/offline/sync";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import { useIslandShown } from "@/components/session/RestIsland";

const HIDDEN_ON = ["/login", "/signup", "/privacy", "/verify-email", "/confirm-email", "/forgot-password", "/reset-password"];
const isSessionPage = (path: string) => /^\/workouts\/[^/]+\/active\/?$/.test(path);

/**
 * Small pill in the page flow: offline, edits waiting for the server, sync
 * failing or session expired. Says « Synchronisé » for a moment when the
 * waiting edits are through, and takes no room otherwise. At the top of
 * every page (MainShell), except the running session, which places it
 * under its header (`inSession`): the rest island covers the top there.
 * Offline while the island is up, the island shows it instead.
 */
export function SyncIndicator({ inSession = false }: { inSession?: boolean }) {
  const pathname = usePathname();
  const online = useOnlineStatus();
  const { state, errorCode, rejected } = useSyncExternalStore(syncStatus.subscribe, syncStatus.get, syncStatus.getServer);
  const pending = useLiveQuery(() => pendingCount(), [], 0);
  const islandShown = useIslandShown();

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

  if (HIDDEN_ON.includes(pathname) || isSessionPage(pathname) !== inSession) return null;
  // The island covers the top: offline shows in it (cloud, details when opened).
  if (!online && islandShown) return null;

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
  } else if (state === "unverified") {
    content = (
      <a href="/verify-email" className="inline-flex items-center gap-1.5">
        <TriangleAlert aria-hidden className="h-3.5 w-3.5" />
        E-mail à confirmer
      </a>
    );
    tone = "bg-amber-500/15 text-amber-700 dark:text-amber-400";
  } else if (state === "error" && pending > 0) {
    content = (
      <button type="button" onClick={() => void syncNow()} className="inline-flex items-center gap-1.5">
        <TriangleAlert aria-hidden className="h-3.5 w-3.5" />
        Synchro en échec{errorCode != null && ` (erreur ${errorCode})`} · réessayer
      </button>
    );
    tone = "bg-red-500/10 text-red-600";
  } else if (rejected && pending > 0 && state !== "syncing") {
    // The others went through; these stay on the device.
    content = (
      <button type="button" onClick={() => void syncNow()} className="inline-flex items-center gap-1.5">
        <TriangleAlert aria-hidden className="h-3.5 w-3.5" />
        {rejected.count > 1 ? `${rejected.count} modifications refusées` : "1 modification refusée"} ({rejected.field}) · réessayer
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
    <div role="status" aria-live="polite" className={clsx("flex justify-center", inSession ? "mt-2" : "pt-2 lg:pt-0 lg:pb-2")}>
      <div className={clsx("inline-flex items-center gap-1.5 rounded-pill px-3 py-1 text-xs font-medium", tone)}>
        {content}
      </div>
    </div>
  );
}
