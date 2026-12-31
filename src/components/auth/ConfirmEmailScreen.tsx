"use client";

import { useEffect, useRef, useState } from "react";
import { getSession } from "next-auth/react";
import { CircleAlert, CircleCheck, MailCheck } from "lucide-react";
import type { ConfirmResult } from "@/lib/server/emailVerification";
import { EmailCard, PRIMARY_BUTTON } from "./EmailCard";

const RESULTS: Record<ConfirmResult, { title: string; text: string; ok: boolean }> = {
  confirmed: { title: "E-mail confirmé", text: "Ton compte est actif.", ok: true },
  used: { title: "Lien déjà utilisé", text: "Ton e-mail est déjà confirmé, tu peux ouvrir l'app.", ok: true },
  replaced: {
    title: "Lien remplacé",
    text: "Un lien plus récent a été envoyé. Ouvre le dernier e-mail reçu.",
    ok: false,
  },
  expired: { title: "Lien expiré", text: "Il n'était valable que 24 heures. Demande un nouveau lien depuis l'app.", ok: false },
  invalid: { title: "Lien invalide", text: "Il est peut-être incomplet. Ouvre-le à nouveau depuis l'e-mail.", ok: false },
};

/**
 * Opened by the emailed link. Opening it confirms nothing (some mail apps
 * open links by themselves): the button does. The token sits after the "#",
 * which browsers never send, and leaves the address bar at once.
 */
export function ConfirmEmailScreen() {
  const token = useRef("");
  const [result, setResult] = useState<ConfirmResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const read = () => {
      const found = window.location.hash.slice(1);
      if (!found) return;
      token.current = found;
      setResult(null);
      // Once Next's router follows the address (its effects run after this
      // one): it would otherwise keep the token in its own copy.
      setTimeout(() => window.history.replaceState(null, "", window.location.pathname));
    };
    read();
    // Another link opened in this same tab only changes the hash.
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  async function confirm() {
    if (!token.current) return setResult("invalid");
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/email-verification/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.current }),
      });
      const data = (await res.json()) as { result?: ConfirmResult };
      if (!data.result) throw new Error("no result");
      setResult(data.result);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  async function openApp() {
    setBusy(true);
    // Renews this browser's session if it has one; else the app asks to sign in.
    await getSession().catch(() => null);
    // A full load: the layout was rendered without this account.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/workouts");
  }

  if (!result) {
    return (
      <EmailCard icon={<MailCheck className="h-6 w-6" />} title="Confirmer mon e-mail">
        <p className="mt-2 text-sm text-muted">Dernière étape pour activer ton compte GymTracker.</p>
        <button type="button" onClick={confirm} disabled={busy} className={`mt-6 ${PRIMARY_BUTTON}`}>
          {busy ? "Confirmation..." : "Confirmer mon e-mail"}
        </button>
        <p role="status" className="mt-4 text-sm text-red-500 empty:mt-0">
          {failed && "Pas de réponse du serveur. Réessaie."}
        </p>
      </EmailCard>
    );
  }
  const { title, text, ok } = RESULTS[result];
  return (
    <EmailCard icon={ok ? <CircleCheck className="h-6 w-6" /> : <CircleAlert className="h-6 w-6" />} title={title}>
      <p role="status" className="mt-2 text-sm text-muted">
        {text}
      </p>
      <button type="button" onClick={openApp} disabled={busy} className={`mt-6 ${PRIMARY_BUTTON}`}>
        Ouvrir GymTracker
      </button>
    </EmailCard>
  );
}
