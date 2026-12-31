"use client";

import { useEffect, useState } from "react";
import { getSession } from "next-auth/react";
import { MailCheck } from "lucide-react";
import { LogoutButton } from "@/components/system/LogoutButton";
import { EmailCard, PRIMARY_BUTTON } from "./EmailCard";

const CHECK_EVERY_MS = 5000;

/** "45 s", or "12 min" from a minute and a half. */
function formatWait(seconds: number) {
  return seconds < 90 ? `${seconds} s` : `${Math.ceil(seconds / 60)} min`;
}

const FAILURES: Record<string, string> = {
  "send-failed": "L'e-mail n'est pas parti. Réessaie dans un instant.",
  limited: "Trop de demandes. Réessaie un peu plus tard.",
  taken: "Un compte existe déjà avec cette adresse.",
  invalid: "Cette adresse n'est pas valide.",
};

/**
 * Where a new account waits until its address is confirmed. Opens the app by
 * itself once it is, even from a link opened on another device: reading the
 * session renews it (see src/auth.ts).
 */
export function VerifyEmailScreen(initial: { email: string; linkSent: boolean; retryIn: number }) {
  const [email, setEmail] = useState(initial.email);
  const [linkSent, setLinkSent] = useState(initial.linkSent);
  const [wait, setWait] = useState(initial.retryIn);
  const [message, setMessage] = useState<{ text: string; failed: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  /** The corrected address, null while it isn't being edited. */
  const [draft, setDraft] = useState<string | null>(null);

  useEffect(() => {
    let done = false;
    async function check() {
      if (done || document.visibilityState !== "visible") return;
      const session = await getSession({ broadcast: false }).catch(() => null);
      if (done || !session?.user || session.user.emailPending) return;
      done = true;
      // A full load: the server renders the app for a verified account.
      window.location.replace("/workouts");
    }
    void check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      done = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);

  // Counts down to a point in time: a phone locked meanwhile finds it right.
  useEffect(() => {
    if (wait <= 0) return;
    const end = Date.now() + wait * 1000;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setWait(left);
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restarted by a new wait only, not by each second
  }, [wait > 0]);

  /** Null when it went through, else what went wrong. */
  async function post(path: string, body?: object): Promise<string | null> {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/email-verification/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      const data = (await res.json().catch(() => null)) as { error?: string; retryIn?: number } | null;
      if (typeof data?.retryIn === "number") setWait(data.retryIn);
      if (res.ok) return null;
      const error = data?.error ?? "unknown";
      // Confirmed in between: the check above opens the app.
      if (error !== "verified") {
        setMessage({ text: FAILURES[error] ?? "Une erreur est survenue. Réessaie.", failed: true });
      }
      return error;
    } catch {
      setMessage({ text: "Pas de connexion. Réessaie.", failed: true });
      return "network";
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (await post("resend")) return;
    setLinkSent(true);
    setMessage({ text: "Nouveau lien envoyé. Le précédent ne marche plus.", failed: false });
  }

  async function changeAddress(e: React.FormEvent) {
    e.preventDefault();
    const next = draft?.trim() ?? "";
    if (next === email) return setDraft(null);
    const error = await post("address", { email: next });
    // The address is changed even when the email to it didn't leave.
    if (error && error !== "send-failed") return;
    setEmail(next);
    setLinkSent(!error);
    setDraft(null);
    if (!error) setMessage({ text: "Adresse modifiée, nouveau lien envoyé.", failed: false });
  }

  return (
    <EmailCard icon={<MailCheck className="h-6 w-6" />} title="Confirme ton e-mail">
      <p className="mt-2 text-sm text-muted">
        {linkSent ? "Ouvre le lien envoyé à " : "Demande un lien de confirmation pour "}
        <strong className="break-all font-semibold text-foreground">{email}</strong>
        {linkSent ? " pour accéder à l'app. Pense à regarder dans les spams." : "."}
      </p>

      {draft === null ? (
        <div className="mt-6 space-y-3">
          <button type="button" onClick={resend} disabled={busy || wait > 0} className={PRIMARY_BUTTON}>
            {wait > 0 ? `Renvoyer dans ${formatWait(wait)}` : linkSent ? "Renvoyer le lien" : "Envoyer le lien"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMessage(null);
              setDraft(email);
            }}
            className="w-full rounded-full border border-border py-3 font-medium"
          >
            Modifier l&apos;adresse
          </button>
        </div>
      ) : (
        <form onSubmit={changeAddress} className="mt-6 space-y-3">
          <label className="block text-sm font-medium" htmlFor="new-email">
            Bonne adresse
          </label>
          <input
            id="new-email"
            type="email"
            required
            autoFocus
            autoComplete="email"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2.5"
          />
          <button type="submit" disabled={busy || wait > 0 || !draft.trim()} className={PRIMARY_BUTTON}>
            {wait > 0 ? `Envoyer dans ${formatWait(wait)}` : "Envoyer le lien"}
          </button>
          <button type="button" onClick={() => setDraft(null)} className="w-full rounded-full border border-border py-3 font-medium">
            Annuler
          </button>
        </form>
      )}

      <p role="status" className={`mt-4 min-h-5 text-sm ${message?.failed ? "text-red-500" : "text-muted"}`}>
        {message?.text}
      </p>

      <LogoutButton />
    </EmailCard>
  );
}
