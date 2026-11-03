"use client";

import { useRef, useState } from "react";
import clsx from "clsx";
import { useToast } from "@/components/system/ToastProvider";

export function ActivityGrid({
  days,
}: {
  days: { key: string; title: string; bg: string }[];
}) {
  const showToast = useToast();
  // `tap` bumps on every tap so re-tapping the same day replays the pop.
  const [selected, setSelected] = useState<{ key: string; tap: number } | null>(
    null,
  );
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function handleSelect(d: { key: string; title: string }) {
    showToast(d.title);
    setSelected((prev) => ({ key: d.key, tap: (prev?.tap ?? 0) + 1 }));
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSelected(null), 1600);
  }

  return (
    <div
      className="grid gap-[3px]"
      dir="ltr"
      style={{ gridTemplateRows: "repeat(7, 16px)", gridAutoFlow: "column", width: "max-content" }}
    >
      {days.map((d) => {
        const isSelected = selected?.key === d.key;
        return (
          <button
            key={isSelected ? `${d.key}-${selected.tap}` : d.key}
            type="button"
            title={d.title}
            onClick={() => handleSelect(d)}
            className={clsx(
              "h-4 w-4 rounded ring-foreground transition-[scale] duration-100 active:scale-90",
              isSelected && "relative z-10 ring-2 ring-inset animate-cell-pop"
            )}
            style={{ background: d.bg }}
          />
        );
      })}
    </div>
  );
}
