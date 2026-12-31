"use client";

import { useState } from "react";
import clsx from "clsx";
import { readNumber, typeNumber } from "@/lib/typing";

/**
 * A small number box: only takes what can be a number between min and max,
 * saved as it is typed. It can be emptied to type another one; left empty or
 * under the minimum, it goes back to the saved value. The arrow keys add or
 * remove one.
 */
export function NumberField({
  id,
  value,
  onChange,
  min,
  max,
  decimals = 0,
  className,
}: {
  id?: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  decimals?: number;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(value).replace(".", ",");

  function save(n: number | null) {
    if (n != null && n >= min && n <= max && n !== value) onChange(n);
  }

  return (
    <input
      id={id}
      type="text"
      inputMode={decimals ? "decimal" : "numeric"}
      autoComplete="off"
      value={shown}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const text = typeNumber(e.target.value, shown, { max, decimals });
        setDraft(text);
        save(readNumber(text));
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        setDraft(null);
        save(Math.min(max, Math.max(min, value + (e.key === "ArrowUp" ? 1 : -1))));
      }}
      className={clsx("tabular-nums", className)}
    />
  );
}
