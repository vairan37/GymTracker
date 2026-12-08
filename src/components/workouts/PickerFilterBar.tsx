"use client";

import clsx from "clsx";
import { PICKER_EQUIPMENT, PICKER_ZONES, toggle, type PickerFilters } from "@/lib/pickerFilters";

/**
 * The exercise picker's filter chips: zones, then equipment, several of each.
 * On a phone each row scrolls sideways; on desktop they wrap.
 */
export function PickerFilterBar({
  value,
  onChange,
  layout,
}: {
  value: PickerFilters;
  onChange: (next: PickerFilters) => void;
  layout: "phone" | "desk";
}) {
  const rows = [
    {
      label: "Zone",
      chips: PICKER_ZONES.map((z) => ({
        key: z.key,
        label: z.label,
        on: value.zones.includes(z.key),
        flip: () => onChange({ ...value, zones: toggle(value.zones, z.key) }),
      })),
    },
    {
      label: "Équipement",
      chips: PICKER_EQUIPMENT.map((g) => ({
        key: g.key,
        label: g.label,
        on: value.equipment.includes(g.key),
        flip: () => onChange({ ...value, equipment: toggle(value.equipment, g.key) }),
      })),
    },
  ];

  return (
    <div className="flex flex-col gap-1.5">
      {rows.map((row) => (
        <div
          key={row.label}
          role="group"
          aria-label={row.label}
          className={clsx(
            "flex gap-1.5",
            layout === "phone" ? "-mx-3 overflow-x-auto px-3 [scrollbar-width:none]" : "flex-wrap"
          )}
        >
          {row.chips.map((c) => (
            <button
              key={c.key}
              type="button"
              aria-pressed={c.on}
              onClick={c.flip}
              className={clsx(
                "shrink-0 whitespace-nowrap rounded-full border font-medium",
                layout === "phone" ? "px-3 py-1.5 text-sm" : "px-2.5 py-1 text-xs",
                c.on ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-muted"
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
