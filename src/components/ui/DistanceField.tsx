"use client";

import { useState } from "react";
import clsx from "clsx";
import { formatKm, parseDistance, typeDistance } from "@/lib/trackMode";

/**
 * A distance in km typed as "5" or "3,2", saved on blur or Enter. What isn't
 * a distance above 0 goes back to the saved value.
 */
export function DistanceField({
  id,
  value,
  onChange,
  className,
}: {
  id?: string;
  value: number;
  onChange: (km: number) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  function commit() {
    if (draft == null) return;
    const km = parseDistance(draft);
    if (km && km !== value) onChange(km);
    setDraft(null);
  }

  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      value={draft ?? formatKm(value)}
      onChange={(e) => setDraft(typeDistance(e.target.value, draft ?? formatKm(value)))}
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
