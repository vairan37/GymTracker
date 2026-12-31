"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CircleAlert, CircleCheck, KeyRound, MailOpen } from "lucide-react";
import type { ResetCheck } from "@/app/api/password-reset/check/route";
import type { ResetAnswer } from "@/app/api/password-reset/confirm/route";
import { withSyncPaused } from "@/lib/offline/sync";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import { PASSWORD_MIN, fieldErrors, newPasswordSchema, type FieldErrors } from "@/lib/password";
import type { DeadLink } from "@/lib/server/passwordReset";
import { EmailCard, PRIMARY_BUTTON } from "./EmailCard";
import { PasswordInput } from "./PasswordInput";

const DEAD: Record<DeadLink | "missing", { title: string; text: string }> = {
  expired: { title: "Lien expiré", text: "Il n'était valable qu'une heure." },
  used: { title: "Lien déjà utilisé", text: "Il a déjà servi à changer le mot de passe." },
  replaced: {
    title: "Lien remplacé",
    text: "Un lien plus récent a été envoyé, ou le mot de passe a changé depuis. Ouvre le dernier e-mail reçu.",
  },
  invalid: { title: "Lien invalide", text: "Il est peut-être incomplet. Ouvre-le à nouveau depuis l'e-mail." },
  // Reloaded: the token left the address bar when the link was opened.
  missing: { title: "Rouvre le lien depuis ton e-mail", text: "Cette page ne garde pas le lien quand on la recharge." },
};

type View =
  | { kind: "checking" }
  | { kind: "unreachable" }
  | { kind: "dead"; state: DeadLink | "missing" }
  | { kind: "form"; email: string }
  | { kind: "changed"; email: string };

const post = (path: string, body: object) =>
  fetch(`/api/password-reset/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

/**
 * Opened by the emailed link. Opening it uses nothing up (some mail apps
 * open links by themselves): sending the form does. The token sits after
 * the "#", which browsers never send, and leaves the address bar at once.
 */
export function ResetPasswordScreen() {
  const online = useOnlineStatus();
  const token = useRef("");
  const [view, setView] = useState<View>({ kind: "checking" });

  const check = useCallback(async () => {
    const checked = token.current;
    if (!checked) return setView({ kind: "dead", state: "missing" });
    setView({ kind: "checking" });
    let next: View = { kind: "unreachable" };
    try {
      const res = await post("check", { token: checked });
      const body = (await res.json()) as ResetCheck;
      if (res.ok) next = body.state === "valid" ? { kind: "form", email: body.email } : { kind: "dead", state: body.state };
    } catch {
      // unreachable
    }
    // Unless another link was opened meanwhile.
    if (token.current === checked) setView(next);
  }, []);

  useEffect(() => {
    const read = () => {
      const found = window.location.hash.slice(1);
      if (found) {
        token.current = found;
        // Once Next's router follows the address (its effects run after this
        // one): it would otherwise keep the token in its own copy.
        setTimeout(() => window.history.replaceState(null, "", window.location.pathname));
      }
      void check();
    };
    read();
    // Another link opened in this same tab only changes the hash.
    const onHash = () => {
      if (window.location.hash.length > 1) read();
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [check]);

  if (view.kind === "checking") {
    return (
      <EmailCard icon={<KeyRound className="h-6 w-6" />} title="Nouveau mot de passe">
        <p role="status" className="mt-2 text-sm text-muted">
          Vérification du lien...
        </p>
      </EmailCard>
    );
  }
  if (view.kind === "unreachable") {
    return (
      <EmailCard icon={<CircleAlert className="h-6 w-6" />} title="Lien pas encore vérifié">
        <p role="status" className="mt-2 text-sm text-muted">
          {online ? "Pas de réponse du serveur." : "Hors ligne : reconnecte-toi au réseau pour choisir ton mot de passe."}
        </p>
        <button type="button" onClick={check} disabled={!online} className={`mt-6 ${PRIMARY_BUTTON}`}>
          Réessayer
        </button>
      </EmailCard>
    );
  }
  if (view.kind === "dead") {
    const { title, text } = DEAD[view.state];
    const Icon = view.state === "missing" ? MailOpen : CircleAlert;
    return (
      <EmailCard icon={<Icon className="h-6 w-6" />} title={title}>
        <p role="status" className="mt-2 text-sm text-muted">
          {text}
        </p>
        <Link href="/forgot-password" className={`mt-6 block text-center ${PRIMARY_BUTTON}`}>
          Demander un nouveau lien
        </Link>
      </EmailCard>
    );
  }
  if (view.kind === "changed") {
    return (
      <EmailCard icon={<CircleCheck className="h-6 w-6" />} title="Mot de passe changé">
        <p role="status" className="mt-2 text-sm text-muted">
          C&apos;est fait pour <strong className="break-all font-semibold text-foreground">{view.email}</strong>. Tu restes
          connecté à ton autre compte sur cet appareil.
        </p>
        <Link href="/workouts" className={`mt-6 block text-center ${PRIMARY_BUTTON}`}>
          Revenir à l&apos;app
        </Link>
      </EmailCard>
    );
  }
  return (
    <ResetForm
      email={view.email}
      online={online}
      send={(values) => post("confirm", { token: token.current, ...values })}
      onChanged={() => setView({ kind: "changed", email: view.email })}
      onDead={(state) => setView({ kind: "dead", state })}
    />
  );
}

function ResetForm({
  email,
  online,
  send,
  onChanged,
  onDead,
}: {
  email: string;
  online: boolean;
  send: (values: { next: string; confirm: string }) => Promise<Response>;
  onChanged: () => void;
  onDead: (state: DeadLink) => void;
}) {
  const [values, setValues] = useState({ next: "", confirm: "" });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !online) return;
    setFailure(null);
    const parsed = newPasswordSchema.safeParse(values);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));

    setBusy(true);
    let leaving = false;
    try {
      // Signed in to this account here: the sync under way ends first, while
      // its session is still good. What isn't sent waits in the outbox.
      const res = await withSyncPaused(() => send(parsed.data));
      const body = (await res.json()) as ResetAnswer;
      if ("error" in body) {
        if (body.error === "invalid") setErrors(body.fields);
        else setFailure("Le mot de passe n'a pas pu être changé. Réessaie dans un instant.");
      } else if (body.state !== "changed") onDead(body.state);
      else if (body.otherAccount) onChanged();
      else {
        leaving = true;
        // A full load: the page may have been rendered for the session just closed.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/login?password-changed");
      }
    } catch {
      setFailure("Pas de réponse du serveur. Vérifie ta connexion, puis réessaie.");
    } finally {
      if (!leaving) setBusy(false);
    }
  }

  const field = (name: "next" | "confirm") => ({
    name,
    value: values[name],
    error: errors[name],
    disabled: !online || busy,
    autoComplete: "new-password" as const,
    onChange: (value: string) => {
      setValues((v) => ({ ...v, [name]: value }));
      setErrors((e) => ({ ...e, [name]: undefined }));
      setFailure(null);
    },
  });

  return (
    <EmailCard icon={<KeyRound className="h-6 w-6" />} title="Nouveau mot de passe">
      <p className="mt-2 text-sm text-muted">
        Pour le compte <strong className="break-all font-semibold text-foreground">{email}</strong>. Tous tes appareils devront se
        reconnecter.
      </p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        {/* Tells password managers which account to update. */}
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
        <PasswordInput {...field("next")} label="Nouveau mot de passe" hint={`${PASSWORD_MIN} caractères minimum.`} />
        <PasswordInput {...field("confirm")} label="Confirme le nouveau mot de passe" />
        <button type="submit" disabled={!online || busy || !values.next || !values.confirm} className={PRIMARY_BUTTON}>
          {busy ? "Enregistrement..." : "Changer le mot de passe"}
        </button>
      </form>
      <p role="status" className={`mt-4 min-h-5 text-sm ${online ? "text-red-500" : "text-muted"}`}>
        {online ? failure : "Hors ligne : reconnecte-toi au réseau pour choisir ton mot de passe."}
      </p>
    </EmailCard>
  );
}
