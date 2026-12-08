"use client";

import clsx from "clsx";
import { Check } from "lucide-react";
import { DeskCard } from "@/components/desktop/DeskCard";
import { beadState } from "@/lib/sessionProgress";
import type { SessionExerciseItem } from "../ActiveSession";

/** Desktop live session, left column: the exercises with their progress; replaces the island's beads. */
export function SessionExerciseList({
  items,
  doneByExercise,
  selected,
  onSelect,
}: {
  items: SessionExerciseItem[];
  doneByExercise: Record<string, number>;
  selected: number;
  onSelect: (index: number) => void;
}) {
  const finished = items.filter((it) => beadState(doneByExercise[it.id] ?? 0, it.plannedSets) === "done").length;
  return (
    <DeskCard title="Exercices" aside={`${finished} / ${items.length}`} className="flex flex-col gap-1">
      <ul className="mt-2 flex flex-col gap-1">
        {items.map((it, i) => {
          const done = doneByExercise[it.id] ?? 0;
          const state = beadState(done, it.plannedSets);
          const isOn = i === selected;
          return (
            <li key={it.id}>
              <button
                onClick={() => onSelect(i)}
                aria-current={isOn ? "step" : undefined}
                className={clsx(
                  "flex w-full items-center gap-2.5 whitespace-nowrap rounded-xl p-2.5 text-left text-[13px]",
                  isOn ? "bg-accent-100 font-semibold text-accent-700" : "hover:bg-surface"
                )}
              >
                <span
                  className={clsx(
                    "grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2 text-[11px]",
                    state === "done" && !isOn && "border-emerald-500 bg-emerald-500 text-white",
                    isOn && "border-accent bg-accent text-accent-foreground",
                    state !== "done" && !isOn && "border-border"
                  )}
                >
                  {state === "done" && !isOn ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate" title={it.exercise.name}>{it.exercise.name}</span>
                <span className="font-mono text-xs text-muted tabular-nums">
                  {done}/{it.plannedSets}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </DeskCard>
  );
}
