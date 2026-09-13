"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import clsx from "clsx";

type HistoryExercise = { id: string; name: string; image: string; target: string; lastLabel: string };
type StatCard = { label: string; value: string };
type WeeklyBar = { key: string; heightPct: number; dateLabel: string };

export function ProgressTabs({
  historyExercises,
  statOverview,
  weeklyBars,
}: {
  historyExercises: HistoryExercise[];
  statOverview: StatCard[];
  weeklyBars: WeeklyBar[];
}) {
  const [tab, setTab] = useState<"history" | "stats">("history");

  return (
    <div className="mx-auto max-w-lg px-4 pb-8">
      <h1 className="pt-4 text-xl font-heading font-bold">Progrès</h1>

      <div className="mt-4 flex gap-1 rounded-btn bg-surface p-1">
        {(
          [
            { key: "history", label: "Historique" },
            { key: "stats", label: "Stats" },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={clsx(
              "flex-1 rounded-sm py-2 text-sm font-semibold",
              tab === t.key ? "bg-accent text-accent-foreground" : "text-muted"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "history" &&
        (historyExercises.length === 0 ? (
          <p className="mt-6 text-center text-muted">
            Aucune série enregistrée pour l&apos;instant. Lance une séance pour commencer à suivre ta
            progression.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {historyExercises.map((ex) => (
              <li key={ex.id}>
                <Link
                  href={`/history/${ex.id}`}
                  className="flex items-center gap-3 rounded-lg border border-border bg-background p-3"
                >
                  <Image
                    src={ex.image}
                    alt=""
                    width={48}
                    height={48}
                    unoptimized
                    className="h-12 w-12 shrink-0 rounded-md object-cover bg-surface"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{ex.name}</p>
                    <p className="truncate text-sm text-muted">{ex.target}</p>
                  </div>
                  {ex.lastLabel && <span className="shrink-0 text-xs text-muted">{ex.lastLabel}</span>}
                </Link>
              </li>
            ))}
          </ul>
        ))}

      {tab === "stats" && (
        <div className="mt-4">
          <div className="grid grid-cols-3 overflow-hidden rounded-lg border border-border">
            {statOverview.map((c) => (
              <div key={c.label} className="border-r border-border p-3 text-center last:border-r-0">
                <div className="font-heading text-lg font-extrabold">{c.value}</div>
                <div className="mt-1 text-[10px] text-muted">{c.label}</div>
              </div>
            ))}
          </div>

          <h2 className="mt-6 mb-2 text-xs font-heading font-bold uppercase tracking-wide text-muted">
            Volume — 8 dernières semaines
          </h2>
          <div className="flex h-[110px] items-end gap-2 border-b border-border pb-0.5">
            {weeklyBars.map((b) => (
              <div key={b.key} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <div className="w-full bg-accent" style={{ height: `${b.heightPct}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-1 flex gap-2">
            {weeklyBars.map((b) => (
              <div key={b.key} className="flex-1 text-center text-[9px] text-muted">
                {b.dateLabel}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
