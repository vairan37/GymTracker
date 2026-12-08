"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import clsx from "clsx";
import { GripVertical } from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { StartWorkoutButton } from "../StartWorkoutButton";
import { duplicateAsTemplate } from "@/lib/workoutActions";
import { RowMenu } from "./RowMenu";

export type DeskTemplate = {
  id: string;
  name: string;
  muscles: string[];
  exercises: number;
  /** Estimated duration, 0 when the template has no set. */
  minutes: number;
  /** « auj. », « 3 j », « jamais »… */
  lastDone: string;
};

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-[10px] bg-surface p-2 text-[11px] text-muted">
      {label}
      <b className="block truncate font-heading text-sm text-foreground">
        {value}
      </b>
    </div>
  );
}

/** A template as a card; the grip is the only drag handle. The next one (first) is ringed. */
export function TemplateCard({
  template: t,
  next,
}: {
  template: DeskTemplate;
  next: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: t.id });

  async function duplicate() {
    setBusy(true);
    const copyId = await duplicateAsTemplate(t.id);
    if (copyId) router.push(`/workouts/${copyId}`);
    else setBusy(false);
  }

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 10 : undefined,
      }}
      className={clsx(
        "flex min-w-0 flex-col gap-2.5 rounded-[18px] bg-panel p-[18px]",
        next && "ring-2 ring-accent",
        isDragging && "shadow-lg",
      )}
    >
      <div className="flex items-start gap-2">
        <Link
          href={`/workouts/${t.id}`}
          className="min-w-0 flex-1 truncate font-heading text-lg font-bold hover:text-accent"
        >
          {t.name}
        </Link>
        <button
          {...attributes}
          {...listeners}
          aria-label={`Déplacer ${t.name}`}
          className="shrink-0 cursor-grab touch-none p-1 text-muted active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </button>
        <RowMenu id={t.id} name={t.name} isTemplate />
      </div>
      <div className="flex min-h-5 flex-wrap gap-1.5">
        {t.muscles.length ? (
          t.muscles.map((m) => (
            <span
              key={m}
              className="whitespace-nowrap rounded-pill bg-surface px-2 py-0.5 text-[11px] font-semibold text-muted"
            >
              {m}
            </span>
          ))
        ) : (
          <span className="text-[11px] text-muted">—</span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Figure label="Exos" value={String(t.exercises)} />
        <Figure
          label="Durée"
          value={t.minutes > 0 ? `~${t.minutes} min` : "—"}
        />
        <Figure label="Dernière" value={t.lastDone} />
      </div>
      <div className="mt-auto flex gap-2 pt-1">
        <StartWorkoutButton
          workoutId={t.id}
          isTemplate
          label="Démarrer"
          className="flex-1 bg-accent! text-center text-sm text-accent-foreground!"
        />
        <Link
          href={`/workouts/${t.id}`}
          className="rounded-pill bg-surface px-3 py-2 text-sm font-semibold"
        >
          Modifier
        </Link>
        <button
          type="button"
          onClick={duplicate}
          disabled={busy}
          className="rounded-pill bg-surface px-3 py-2 text-sm font-semibold disabled:opacity-50"
        >
          Dupliquer
        </button>
      </div>
    </div>
  );
}
