"use client";

import { useState, useSyncExternalStore } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { getMeta } from "@/lib/offline/db";
import { syncNow, syncStatus } from "@/lib/offline/sync";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import { useToast } from "./ToastProvider";
import { formatRelative } from "@/components/stats/format";

/**
 * « Resynchroniser »: reloads every workout and set from the server into
 * this device (edits not sent yet are kept and sent first). For a device
 * whose data looks off.
 */
export function ResyncButton() {
  const online = useOnlineStatus();
  const showToast = useToast();
  const { state } = useSyncExternalStore(syncStatus.subscribe, syncStatus.get, syncStatus.getServer);
  const lastSyncedAt = useLiveQuery(() => getMeta("lastSyncedAt"));
  const [running, setRunning] = useState(false);

  async function resync() {
    setRunning(true);
    await syncNow({ full: true });
    setRunning(false);
    const after = syncStatus.get().state;
    showToast(after === "idle" ? "Données rechargées depuis le serveur" : "La resynchronisation a échoué");
  }

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={resync}
        disabled={!online || running || state === "syncing"}
        className="w-full rounded-full border border-border bg-surface py-3 font-medium disabled:opacity-50"
      >
        {running ? "Resynchronisation…" : "Resynchroniser"}
      </button>
      <p className="mt-1.5 text-center text-xs text-muted">
        {!online
          ? "Disponible avec une connexion."
          : lastSyncedAt
            ? `Dernière synchro ${formatRelative(new Date(lastSyncedAt), new Date())}`
            : "Pas encore synchronisé sur cet appareil."}
      </p>
    </div>
  );
}
