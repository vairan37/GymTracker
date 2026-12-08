"use client";

import Link from "next/link";
import clsx from "clsx";
import { DeskCard } from "@/components/desktop/DeskCard";
import type { TemplateSummary } from "@/lib/stats";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";

const setsFormat = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between border-b border-border py-2 text-sm last:border-0">
      <span className="text-muted">{label}</span>
      <b className="font-heading">{value}</b>
    </div>
  );
}

/** The editor's right column: time, sets and exercises, sets per muscle, then the actions. */
export function EditorSummary({
  summary,
  workoutId,
  isTemplate,
  busy,
  deleting,
  onStart,
  onDuplicate,
  onDelete,
  className,
}: {
  summary: TemplateSummary;
  workoutId: string;
  isTemplate: boolean;
  busy: boolean;
  deleting: boolean;
  onStart: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  className?: string;
}) {
  const online = useOnlineStatus();
  const max = Math.max(1, ...summary.muscles.map((m) => m.sets));
  return (
    <div className={clsx("flex flex-col gap-4", className)}>
      <DeskCard title="Résumé">
        <div className="mt-2">
          <Line
            label="Durée estimée"
            value={summary.minutes > 0 ? `~${summary.minutes} min` : "—"}
          />
          <Line label="Séries" value={String(summary.sets)} />
          <Line label="Exercices" value={String(summary.exercises)} />
        </div>
        {summary.muscles.length > 0 && (
          <ul className="mt-3 flex flex-col gap-2 text-xs">
            {summary.muscles.map((m) => (
              <li
                key={m.slug}
                className="grid grid-cols-[80px_minmax(0,1fr)_28px] items-center gap-2"
              >
                <span className="truncate">{m.label}</span>
                <span className="h-2.5 overflow-hidden rounded-md bg-surface">
                  <span
                    className="block h-full rounded-md bg-accent"
                    style={{ width: `${(m.sets / max) * 100}%` }}
                  />
                </span>
                <span className="text-right font-heading tabular-nums">
                  {setsFormat.format(m.sets)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </DeskCard>
      <div className="flex flex-col gap-2">
        {isTemplate ? (
          <button
            onClick={onStart}
            disabled={busy || summary.exercises === 0}
            className="rounded-btn bg-accent py-2.5 text-sm font-semibold text-accent-foreground disabled:opacity-50"
          >
            Démarrer une séance
          </button>
        ) : (
          <Link
            href={`/workouts/${workoutId}/active`}
            className="rounded-btn bg-accent py-2.5 text-center text-sm font-semibold text-accent-foreground"
          >
            Démarrer la séance
          </Link>
        )}
        <button
          onClick={onDuplicate}
          disabled={busy || !online}
          className="rounded-btn bg-panel py-2.5 text-sm font-semibold disabled:opacity-50"
        >
          Dupliquer
        </button>
        <button
          onClick={onDelete}
          disabled={deleting || !online}
          className="rounded-btn bg-panel py-2.5 text-sm font-semibold text-red-500 disabled:opacity-50"
        >
          Supprimer
        </button>
      </div>
    </div>
  );
}
