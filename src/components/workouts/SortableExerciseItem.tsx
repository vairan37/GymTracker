"use client";

import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { useExerciseNote } from "@/components/exercises/ExerciseNote";
import { GripVertical, X } from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { SetPlan } from "@/lib/sets";
import { SetPlanControls } from "./SetPlanControls";
import type { WorkoutExerciseItem } from "./WorkoutEditor";

export function SortableExerciseItem({
  item,
  onPlanChange,
  onRemove,
}: {
  item: WorkoutExerciseItem;
  onPlanChange: (id: string, patch: Partial<SetPlan>) => void;
  onRemove: (id: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.id });
  const note = useExerciseNote(item.exercise.id);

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
      <ExerciseImage src={item.exercise.image} alt="" size={48} className="h-12 w-12 shrink-0 rounded-lg object-cover bg-background" />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <p className="truncate font-medium">{item.exercise.name}</p>
          {note.pencil}
        </div>
        {note.line && <div className="flex">{note.line}</div>}
        {note.editor}
        <SetPlanControls item={item} onPlanChange={onPlanChange} />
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
