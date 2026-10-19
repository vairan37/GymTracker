"use client";

import clsx from "clsx";

/** A row of mutually exclusive buttons (aria-pressed), e.g. a chart's metric or range. */
export function ToggleGroup<K extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** Accessible name of the group. */
  label: string;
  options: readonly { key: K; label: string }[];
  value: K;
  onChange: (key: K) => void;
}) {
  return (
    <div role="group" aria-label={label} className="mb-3 flex gap-1">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          aria-pressed={o.key === value}
          onClick={() => onChange(o.key)}
          className={clsx(
            "flex-1 rounded-sm border py-1 text-xs font-semibold",
            o.key === value ? "border-accent bg-accent-100 text-accent-700" : "border-border text-muted"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
