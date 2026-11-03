"use client";

import { useRef, useState } from "react";
import clsx from "clsx";
import { useToast } from "@/components/system/ToastProvider";

export function ActivityGrid({ days }: { days: { key: string; title: string; bg: string }[] }) {
  const showToast = useToast();
  const [selected, setSelected] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function handleSelect(d: { key: string; title: string }) {
    showToast(d.title);
    setSelected(d.key);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSelected(null), 1600);
  }

  return (
    <div
      className="grid gap-[3px]"
      dir="ltr"
      style={{ gridTemplateRows: "repeat(7, 16px)", gridAutoFlow: "column", width: "max-content" }}
    >
      {days.map((d) => (
        <button
          key={d.key}
          type="button"
          title={d.title}
          onClick={() => handleSelect(d)}
          className={clsx("h-4 w-4 rounded ring-foreground", selected === d.key && "ring-2 ring-inset")}
          style={{ background: d.bg }}
        />
      ))}
    </div>
  );
}
