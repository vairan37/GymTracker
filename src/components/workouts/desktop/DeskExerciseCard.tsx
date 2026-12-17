"use client";

import { GripVertical, X } from "lucide-react";
import { useExerciseNote } from "@/components/exercises/ExerciseNote";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import type { SetPlan } from "@/lib/sets";
import { InlineSetPlan } from "./InlineSetPlan";
import type { WorkoutExerciseItem } from "../WorkoutEditor";

/** An exercise of the edited workout on desktop: grip, image, name and remove, then its set plan. */
export function DeskExerciseCard({
  item,
  onPlanChange,
  onRemove,
}: {
  item: WorkoutExerciseItem;
  onPlanChange: (id: string, patch: Partial<SetPlan>) => void;
  onRemove: (id: string) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id });
  const note = useExerciseNote(item.exercise.id);
  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 10 : undefined,
      }}
      className={clsx(
        "grid grid-cols-[16px_44px_minmax(0,1fr)_28px] items-center gap-x-3 gap-y-2 rounded-[14px] bg-surface p-3 text-sm",
        isDragging && "shadow-lg",
      )}
    >
      <button
        {...attributes}
        {...listeners}
        aria-label={`Réordonner ${item.exercise.name}`}
        className="cursor-grab touch-none text-muted active:cursor-grabbing"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <ExerciseImage
        src={item.exercise.image}
        alt=""
        size={44}
        className="h-11 w-11 rounded-[10px] bg-panel object-cover"
      />
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-1.5">
          <b className="block truncate">{item.exercise.name}</b>
          {note.pencil}
        </div>
        <small className="block truncate text-[11px] text-muted">
          {item.exercise.target} · {item.exercise.equipment}
        </small>
        {note.line && <div className="flex">{note.line}</div>}
        {note.editor}
      </div>
      <button
        aria-label={`Retirer ${item.exercise.name}`}
        onClick={() => onRemove(item.id)}
        className="grid h-7 w-7 place-items-center rounded-lg text-red-500 hover:bg-panel"
      >
        <X className="h-4 w-4" />
      </button>
      <div className="col-span-2 col-start-3">
        <InlineSetPlan item={item} onPlanChange={onPlanChange} />
      </div>
    </li>
  );
}
