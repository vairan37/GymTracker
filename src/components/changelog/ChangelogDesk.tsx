"use client";

import { useState } from "react";
import clsx from "clsx";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { DeskCard } from "@/components/desktop/DeskCard";
import type { ChangelogEntry } from "@/lib/changelog";
import { formatDate } from "./ChangelogList";

/** Desktop changelog: versions on the left, the chosen version's notes on the right. */
export function ChangelogDesk({ entries }: { entries: ChangelogEntry[] }) {
  const [version, setVersion] = useState(entries[0]?.version);
  const current = entries.find((e) => e.version === version) ?? entries[0];

  return (
    <div className="flex flex-col gap-4">
      <DesktopTopBar title="Notes de mise à jour" subtitle="Ce qui a changé dans GymTracker" />
      <div className="grid grid-cols-[220px_minmax(0,1fr)] items-start gap-4">
        <DeskCard className="sticky top-4">
          <ul className="flex flex-col gap-0.5">
            {entries.map((e) => (
              <li key={e.version}>
                <button
                  type="button"
                  aria-pressed={e.version === current?.version}
                  onClick={() => setVersion(e.version)}
                  className={clsx(
                    "flex w-full items-baseline justify-between rounded-[10px] px-2.5 py-2 text-left text-sm",
                    e.version === current?.version ? "bg-accent-100 font-semibold text-accent-700" : "hover:bg-surface"
                  )}
                >
                  v{e.version}
                  {e.date && <span className="text-[11px] font-normal text-muted">{formatDate(e.date, true)}</span>}
                </button>
              </li>
            ))}
          </ul>
        </DeskCard>
        {current && (
          <DeskCard>
            {current.date && <div className="text-xs text-muted">{formatDate(current.date)}</div>}
            <h2 className="mt-1 font-heading text-xl font-bold">Version {current.version}</h2>
            <ul className="mt-4 list-disc space-y-2 pl-5 text-sm">
              {current.changes.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </DeskCard>
        )}
      </div>
    </div>
  );
}
