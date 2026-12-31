"use client";

import { useState } from "react";
import clsx from "clsx";
import { formatDuration, parseDuration, typeDuration } from "@/lib/trackMode";

/**
 * A duration typed as "20", "20:00" or "1:05:30", saved on blur or Enter.
 * What isn't a duration goes back to the saved value.
 */
export function DurationField({
  id,
  value,
  onChange,
  className,
  label,
}: {
  id?: string;
  value: number;
  onChange: (seconds: number) => void;
  className?: string;
  /** Accessible name when no <label> points at the field. */
  label?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    if (draft == null) return;
    const seconds = parseDuration(draft);
    if (seconds != null && seconds > 0 && seconds !== value) onChange(seconds);
    setDraft(null);
  }

  return (
    <input
      id={id}
      type="text"
      inputMode="text"
      aria-label={label}
      placeholder="min:s"
      value={draft ?? formatDuration(value)}
      onChange={(e) => setDraft(typeDuration(e.target.value, draft ?? formatDuration(value)))}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        else if (e.key === "Escape") setDraft(null);
      }}
      className={clsx("tabular-nums", className)}
    />
  );
}
