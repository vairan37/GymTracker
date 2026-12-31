"use client";

import { useState } from "react";
import { formatWait } from "@/lib/formatWait";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import { useCountdown } from "@/lib/useCountdown";

/** In place of the form, when the current password is forgotten: a link to the account's address, once confirmed. */
export function ResetLinkPanel({ email, onBack }: { email: string; onBack: () => void }) {
  const online = useOnlineStatus();
  const [wait, setWait] = useCountdown();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function send() {
    setBusy(true);
    setFailure(null);
    try {
      const res = await fetch("/api/account/password/reset-link", { method: "POST" });
      const body = (await res.json().catch(() => null)) as { retryIn?: number } | null;
      if (body?.retryIn) setWait(body.retryIn);
      if (res.ok) setSent(true);
      else if (res.status === 401) setFailure("Ta session a expiré. Reconnecte-toi, ou demande un lien depuis la page de connexion.");
      else if (res.status === 429) setFailure("Trop de demandes. Attends un peu avant d'en refaire une.");
      else setFailure("L'e-mail n'est pas parti. Réessaie dans un instant.");
    } catch {
      setFailure("Pas de réponse du serveur. Vérifie ta connexion, puis réessaie.");
    } finally {
      setBusy(false);
    }
  }

  const address = <strong className="break-all font-semibold text-foreground">{email}</strong>;
  return (
    <div className="space-y-4">
      <div role="status" className="space-y-2 text-sm text-muted">
        {sent ? (
          <>
            <p>E-mail envoyé à {address}.</p>
            <p>Ouvre le lien pour choisir un nouveau mot de passe. Il est valable 1 heure. Pense à regarder dans les spams.</p>
          </>
        ) : (
          <>
            <p>Envoyer un lien à {address} pour choisir un nouveau mot de passe ?</p>
            <p>Ton mot de passe actuel reste valable en attendant.</p>
          </>
        )}
      </div>
      <button
        type="button"
        onClick={send}
        disabled={!online || busy || wait > 0}
        className="w-full rounded-full bg-accent py-3 font-medium text-accent-foreground tabular-nums disabled:opacity-50"
      >
        {busy ? "Envoi..." : wait > 0 ? `Renvoyer dans ${formatWait(wait)}` : sent ? "Renvoyer le lien" : "Envoyer le lien"}
      </button>
      <button type="button" onClick={onBack} className="w-full rounded-full border border-border py-3 font-medium">
        {sent ? "Retour" : "Annuler"}
      </button>
      <p role="alert" className={`text-sm empty:hidden ${online ? "text-red-500" : "text-muted"}`}>
        {online ? failure : "Hors ligne : reconnecte-toi au réseau pour demander un lien."}
      </p>
    </div>
  );
}
