"use client";

import { useState } from "react";
import Link from "next/link";
import { KeyRound, MailCheck } from "lucide-react";
import { formatWait } from "@/lib/formatWait";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import { EmailCard, PRIMARY_BUTTON } from "./EmailCard";

const SECONDARY_BUTTON = "block w-full rounded-full border border-border py-3 text-center font-medium";

/** Asks for a link by email. What it shows is the same whether the account exists or not. */
export function ForgotPasswordScreen() {
  const online = useOnlineStatus();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !online) return;
    setBusy(true);
    setFailure(null);
    try {
      const res = await fetch("/api/password-reset/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body = (await res.json().catch(() => null)) as { retryIn?: number } | null;
      if (res.ok) setSent(true);
      else if (res.status === 400) setFailure("Cette adresse n'est pas valide.");
      else if (res.status === 429) setFailure(`Trop de demandes. Réessaie dans ${formatWait(body?.retryIn ?? 3600)}.`);
      else setFailure("La demande n'est pas passée. Réessaie dans un instant.");
    } catch {
      setFailure("Pas de réponse du serveur. Vérifie ta connexion, puis réessaie.");
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <EmailCard icon={<MailCheck className="h-6 w-6" />} title="Regarde tes e-mails">
        <p role="status" className="mt-2 text-sm text-muted">
          Si un compte existe avec cette adresse, un e-mail a été envoyé.
        </p>
        <p className="mt-2 text-sm text-muted">
          Le lien est valable 1 heure. Rien reçu ? Regarde dans les spams, ou refais une demande dans quelques minutes.
        </p>
        <div className="mt-6 space-y-3">
          <Link href="/login" className={`block text-center ${PRIMARY_BUTTON}`}>
            Retour à la connexion
          </Link>
          <button type="button" onClick={() => setSent(false)} className={SECONDARY_BUTTON}>
            Refaire une demande
          </button>
        </div>
      </EmailCard>
    );
  }
  return (
    <EmailCard icon={<KeyRound className="h-6 w-6" />} title="Mot de passe oublié">
      <p className="mt-2 text-sm text-muted">Reçois un lien par e-mail pour en choisir un nouveau.</p>
      <form onSubmit={submit} className="mt-6 space-y-3">
        <label className="block text-sm font-medium" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setFailure(null);
          }}
          disabled={!online || busy}
          className="w-full rounded-lg border border-border bg-background px-3 py-2.5 disabled:opacity-50"
        />
        <button type="submit" disabled={!online || busy || !email.trim()} className={PRIMARY_BUTTON}>
          {busy ? "Envoi..." : "Envoyer le lien"}
        </button>
        <Link href="/login" className={SECONDARY_BUTTON}>
          Retour à la connexion
        </Link>
      </form>
      <p role="status" className={`mt-4 min-h-5 text-sm ${online ? "text-red-500" : "text-muted"}`}>
        {online ? failure : "Hors ligne : reconnecte-toi au réseau pour demander un lien."}
      </p>
    </EmailCard>
  );
}
