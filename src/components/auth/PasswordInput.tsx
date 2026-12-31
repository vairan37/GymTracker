"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { PASSWORD_MAX, type PasswordField } from "@/lib/password";

/** A password with its label, its error or hint, and a button to see what is typed. */
export function PasswordInput({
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
