"use client";

import { useId, useRef, useState } from "react";
import { getSession } from "next-auth/react";
import { Eye, EyeOff } from "lucide-react";
import type { ChangePasswordError } from "@/app/api/account/password/route";
import { formatWait } from "@/lib/formatWait";
import { withSyncPaused } from "@/lib/offline/sync";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import { PASSWORD_MAX, PASSWORD_MIN, changePasswordSchema, fieldErrors, type FieldErrors, type PasswordField } from "@/lib/password";

const EMPTY = { current: "", next: "", confirm: "" };
const FAILED = "Le mot de passe n'a pas pu être changé. Réessaie dans un instant.";

/**
 * Changes the password, online only: it never goes through the outbox and
 * nothing typed here is stored on the device.
 */
export function ChangePasswordForm({ email }: { email: string }) {
  const online = useOnlineStatus();
  const form = useRef<HTMLFormElement>(null);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  function edit(field: PasswordField, value: string) {
    setValues((v) => ({ ...v, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
    setFailure(null);
    setDone(false);
  }

  function showErrors(fields: FieldErrors) {
    setErrors(fields);
    const first = (["current", "next", "confirm"] as const).find((f) => fields[f]);
    if (first) form.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !online) return;
    setFailure(null);
    setDone(false);
    const parsed = changePasswordSchema.safeParse(values);
    if (!parsed.success) return showErrors(fieldErrors(parsed.error));

    setBusy(true);
    try {
      const res = await withSyncPaused(() =>
        fetch("/api/account/password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        })
      );
      const body = (await res.json().catch(() => null)) as (Partial<ChangePasswordError> & { signedIn?: boolean }) | null;
      if (res.ok) {
        setValues(EMPTY);
        setErrors({});
        // The password is changed, but this device didn't get its new session.
        if (!body?.signedIn || !(await getSession())) return signInAgain();
        setDone(true);
      } else if (res.status === 401) signInAgain();
      else if (body?.fields) showErrors(body.fields);
      else if (res.status === 429) setFailure(`Trop d'essais. Réessaie dans ${formatWait(body?.retryIn ?? 900)}.`);
      else setFailure(FAILED);
    } catch {
      setFailure("Pas de réponse du serveur. Vérifie ta connexion, puis réessaie.");
    } finally {
      setBusy(false);
    }
  }

  const field = (name: PasswordField) => ({
    name,
    value: values[name],
    error: errors[name],
    disabled: !online || busy,
    onChange: (value: string) => edit(name, value),
  });

  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-4">
      {/* Tells password managers which account to update. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <PasswordInput {...field("current")} label="Mot de passe actuel" autoComplete="current-password" />
      <PasswordInput
        {...field("next")}
        label="Nouveau mot de passe"
        autoComplete="new-password"
        hint={`${PASSWORD_MIN} caractères minimum.`}
      />
      <PasswordInput {...field("confirm")} label="Confirme le nouveau mot de passe" autoComplete="new-password" />
      <p className="text-sm text-muted">Tes autres appareils devront se reconnecter.</p>

      <button
        type="submit"
        disabled={!online || busy || !values.current || !values.next || !values.confirm}
        className="w-full rounded-full bg-accent py-3 font-medium text-accent-foreground disabled:opacity-50"
      >
        {busy ? "Enregistrement..." : "Changer le mot de passe"}
      </button>
      <div role="status" className="text-sm">
        {!online ? (
          <p className="text-muted">Hors ligne : reconnecte-toi au réseau pour changer ton mot de passe.</p>
        ) : failure ? (
          <p className="text-red-500">{failure}</p>
        ) : (
          done && <p className="font-medium text-green-700 dark:text-green-400">Mot de passe changé.</p>
        )}
      </div>
    </form>
  );
}

/** The device's data stays: it syncs again after signing in. */
function signInAgain() {
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/login");
}

function PasswordInput({
  name,
  label,
  value,
  error,
  hint,
  autoComplete,
  disabled,
  onChange,
}: {
  name: PasswordField;
  label: string;
  value: string;
  error?: string;
  hint?: string;
  autoComplete: "current-password" | "new-password";
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div>
      <label className="text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <div className="relative mt-1">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={PASSWORD_MAX}
          disabled={disabled}
          aria-invalid={error != null}
          aria-describedby={error || hint ? `${id}-note` : undefined}
          className="w-full rounded-lg border border-border bg-surface py-2.5 pl-3 pr-12 aria-invalid:border-red-500 disabled:opacity-50"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          disabled={disabled}
          aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted disabled:opacity-50"
        >
          <Icon aria-hidden className="h-5 w-5" />
        </button>
      </div>
      {(error || hint) && (
        <p id={`${id}-note`} role={error ? "alert" : undefined} className={`mt-1 text-sm ${error ? "text-red-500" : "text-muted"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
