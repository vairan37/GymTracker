"use client";

import { useSyncExternalStore } from "react";
import { syncNow, syncStatus } from "@/lib/offline/sync";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";

/** Shown by the pages read from IndexedDB until the first sync has filled it. */
export function FirstSyncNotice() {
  const online = useOnlineStatus();
  const { state } = useSyncExternalStore(syncStatus.subscribe, syncStatus.get, syncStatus.getServer);
  const failed = state === "error";
  return (
    <div className="mx-auto max-w-lg p-6 text-center text-sm text-muted">
      {state === "unauthorized" ? (
        <p>
          Ta session a expiré.{" "}
          <a href="/login" className="underline">
            Se reconnecter
          </a>
        </p>
      ) : state === "unverified" ? (
        <p>
          Ton adresse e-mail n&apos;est pas encore confirmée.{" "}
          <a href="/verify-email" className="underline">
            Confirmer
          </a>
        </p>
      ) : !online ? (
        <p>Hors ligne : tes données n&apos;ont pas encore été téléchargées sur cet appareil. Reconnecte-toi au réseau une première fois.</p>
      ) : failed ? (
        <p>
          Le chargement de tes données a échoué.{" "}
          <button type="button" onClick={() => void syncNow()} className="underline">
            Réessayer
          </button>
        </p>
      ) : (
        <p>Chargement de tes données...</p>
      )}
    </div>
  );
}
