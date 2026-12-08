"use client";

import { useState } from "react";

/** Saves the user's marketplace display name. Returns the saved name, or null with `error` set. */
export async function saveDisplayName(value: string): Promise<{ displayName: string | null; error?: string }> {
  const res = await fetch("/api/account", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ displayName: value.trim() || null }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) return { displayName: null, error: data.error ?? "L'enregistrement a échoué. Réessaie." };
  return { displayName: data.displayName ?? null };
}

/** The display name shown on the user's published exercises (Réglages, and the publish dialog). */
export function DisplayNameField({
  initial,
  onSaved,
  autoFocus,
}: {
  initial: string | null;
  onSaved?: (displayName: string | null) => void;
  autoFocus?: boolean;
}) {
  const [value, setValue] = useState(initial ?? "");
  const [saved, setSaved] = useState(initial ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = value.trim() !== saved;

  async function submit() {
    if (busy || !dirty) return;
    setBusy(true);
    setError(null);
    const res = await saveDisplayName(value);
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setSaved(res.displayName ?? "");
    setValue(res.displayName ?? "");
    onSaved?.(res.displayName);
  }

  return (
    // Not a <form>: it also sits inside the exercise creation form.
    <div>
      <div className="flex items-center gap-2">
        <input
          aria-label="Pseudo"
          placeholder="Pseudo"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={24}
          autoFocus={autoFocus}
          autoCapitalize="none"
          autoCorrect="off"
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault(); // never submits an enclosing form
              submit();
            }
          }}
          className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={submit}
          disabled={busy || !dirty}
          className="shrink-0 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-foreground disabled:opacity-40"
        >
          Enregistrer
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-500">
          {error}
        </p>
      )}
    </div>
  );
}
