"use client";

import Image from "next/image";
import { GripVertical, X } from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { WorkoutExerciseItem } from "./WorkoutEditor";

export function SortableExerciseItem({
  item,
  onPlannedSetsChange,
  onRemove,
}: {
  item: WorkoutExerciseItem;
  onPlannedSetsChange: (id: string, plannedSets: number) => void;
  onRemove: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : undefined,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-3 rounded-xl border border-border bg-surface p-3 ${
        isDragging ? "shadow-lg" : ""
      }`}
    >
      <button
        {...attributes}
        {...listeners}
        aria-label="Réordonner"
        className="shrink-0 touch-none text-muted"
      >
        <GripVertical className="h-5 w-5" />
      </button>
      <Image
        src={item.exercise.image}
        alt=""
        width={48}
        height={48}
        unoptimized
        className="h-12 w-12 shrink-0 rounded-lg object-cover bg-background"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{item.exercise.name}</p>
        <div className="mt-1 flex items-center gap-2">
          <label className="text-sm text-muted">Séries prévues</label>
          <input
            type="number"
            min={1}
            max={20}
            value={item.plannedSets}
            onChange={(e) =>
              onPlannedSetsChange(item.id, Number(e.target.value) || 1)
            }
            className="w-14 rounded-md border border-border bg-background px-2 py-1 text-center"
          />
        </div>
      </div>
      <button
        aria-label="Retirer"
        onClick={() => onRemove(item.id)}
        className="shrink-0 rounded-md border border-border px-2 py-1 text-sm text-red-500"
      >
        <X className="h-4 w-4" />
      </button>
    </li>
  );
}
