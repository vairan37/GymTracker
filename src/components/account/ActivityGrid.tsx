"use client";

import { useToast } from "@/components/system/ToastProvider";

export function ActivityGrid({ days }: { days: { key: string; title: string; bg: string }[] }) {
  const showToast = useToast();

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
          onClick={() => showToast(d.title)}
          className="h-4 w-4 rounded"
          style={{ background: d.bg }}
        />
      ))}
    </div>
  );
}
