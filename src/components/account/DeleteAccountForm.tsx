"use client";

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { TriangleAlert } from "lucide-react";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { formatWait } from "@/lib/formatWait";
import { pendingCount, withSyncPaused } from "@/lib/offline/sync";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import { wipeAccount } from "@/lib/offline/wipeAccount";
import type { PasswordError } from "@/lib/server/passwordResponses";
import { ExportButton } from "./ExportButton";
import { leaveDeletedAccount } from "./leaveDeletedAccount";
import { ResetLinkPanel } from "./ResetLinkPanel";

/** Deletes the account, online only: it never goes through the outbox. */
export function DeleteAccountForm({ userId, email }: { userId: string; email: string }) {
  const online = useOnlineStatus();
  const pending = useLiveQuery(() => pendingCount(), [], 0);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();
  const [failure, setFailure] = useState<string | null>(null);
  const [forgotten, setForgotten] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !online) return;
    setBusy(true);
    setError(undefined);
    setFailure(null);
    let leaving = false;
    try {
      await withSyncPaused(async () => {
        const res = await fetch("/api/account/delete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ current: password }),
        });
        if (res.ok) {
          leaving = true;
          // If this fails, the next sync learns the account is gone and tries again.
          await wipeAccount(userId).catch(() => {});
          return leaveDeletedAccount();
        }
        const body = (await res.json().catch(() => null)) as PasswordError | null;
        if (res.status === 401) setFailure("Ta session a expiré. Reconnecte-toi, puis recommence. Rien n'a été supprimé.");
        else if (body?.fields?.current) setError(body.fields.current);
        else if (res.status === 429) setFailure(`Trop d'essais. Réessaie dans ${formatWait(body?.retryIn ?? 900)}, ou demande un lien par e-mail.`);
        else setFailure("Le compte n'a pas pu être supprimé. Rien n'a changé, réessaie dans un instant.");
      });
    } catch {
      // The answer was lost: the account may be gone. The sync finds out.
      if (!leaving) setFailure("Pas de réponse du serveur. Vérifie ta connexion, puis réessaie.");
    } finally {
      if (!leaving) setBusy(false);
    }
  }

  if (forgotten) return <ResetLinkPanel email={email} onBack={() => setForgotten(false)} />;
  return (
    <div className="space-y-6">
      <div className="space-y-2 text-sm">
        <p className="font-semibold">Ton compte et tes données seront supprimés tout de suite. C&apos;est définitif.</p>
        <ul className="list-disc space-y-1 pl-5 text-muted marker:text-muted">
          <li>Ton profil et tes réglages</li>
          <li>Tes modèles, tes séances, tes séries et tes statistiques</li>
          <li>Tes notes et tes exercices perso, avec leurs images</li>
          <li>Tes demandes d&apos;évolution</li>
        </ul>
        <p className="text-muted">
          Tes exercices publiés quittent le marketplace. Ceux qui les ont déjà ajoutés gardent leur copie, sans ton nom.
        </p>
      </div>

      {pending > 0 && (
        <p role="status" className="flex gap-2 rounded-lg bg-amber-500/15 p-3 text-sm text-amber-700 dark:text-amber-400">
          <TriangleAlert aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {pending > 1 ? `${pending} modifications` : "1 modification"} de cet appareil pas encore synchronisée
            {pending > 1 && "s"} : elle{pending > 1 ? "s ne seront" : " ne sera"} pas dans le fichier et disparaîtr
            {pending > 1 ? "ont" : "a"} avec le compte.
          </span>
        </p>
      )}

      <ExportButton disabled={!online || busy} />

      <form onSubmit={submit} noValidate className="space-y-4">
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <div>
          <PasswordInput
            name="current"
            label="Mot de passe actuel"
            autoComplete="current-password"
            value={password}
            error={error}
            disabled={!online || busy}
            onChange={(value) => {
              setPassword(value);
              setError(undefined);
              setFailure(null);
            }}
          />
          <button
            type="button"
            onClick={() => setForgotten(true)}
            disabled={!online || busy}
            className="mt-1 py-1 text-sm font-medium text-accent disabled:opacity-50"
          >
            Mot de passe oublié ?
          </button>
        </div>
        <button
          type="submit"
          disabled={!online || busy || !password}
          className="w-full rounded-full bg-red-600 py-3 font-medium text-white disabled:opacity-50"
        >
          {busy ? "Suppression..." : "Supprimer définitivement"}
        </button>
        <p role="status" className={`text-sm empty:hidden ${online ? "text-red-500" : "text-muted"}`}>
          {online ? failure : "Hors ligne : reconnecte-toi au réseau pour supprimer ton compte."}
        </p>
      </form>
    </div>
  );
}
