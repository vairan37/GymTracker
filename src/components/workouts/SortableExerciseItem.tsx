"use client";

import Image from "next/image";
import { GripVertical, X } from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import clsx from "clsx";
import {
  MAX_DROP_STEPS,
  MIN_DROP_STEPS,
  parseSetType,
  SET_TYPE_LABELS,
  SET_TYPES,
  type SetPlan,
} from "@/lib/sets";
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
              onPlanChange(item.id, { plannedSets: Number(e.target.value) || 1 })
            }
            className="w-14 rounded-md border border-border bg-background px-2 py-1 text-center"
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {SET_TYPES.map((type) => (
            <Chip
              key={type}
              active={parseSetType(item.plannedSetType) === type}
              onClick={() => onPlanChange(item.id, { plannedSetType: type })}
            >
              {SET_TYPE_LABELS[type]}
            </Chip>
          ))}
        </div>
        {parseSetType(item.plannedSetType) === "drop" && (
          <div className="mt-2 space-y-2 text-sm text-muted">
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={`drop-steps-${item.id}`}>Paliers</label>
              <input
                id={`drop-steps-${item.id}`}
                type="number"
                min={MIN_DROP_STEPS}
                max={MAX_DROP_STEPS}
                value={item.dropSteps}
                onChange={(e) =>
                  onPlanChange(item.id, {
                    dropSteps: Math.min(MAX_DROP_STEPS, Math.max(MIN_DROP_STEPS, Number(e.target.value) || MIN_DROP_STEPS)),
                  })
                }
                className="w-12 rounded-md border border-border bg-background px-2 py-1 text-center text-foreground"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label htmlFor={`drop-amount-${item.id}`}>Baisse par palier</label>
              <input
                id={`drop-amount-${item.id}`}
                type="number"
                inputMode="decimal"
                min={0}
                value={item.dropAmount}
                onChange={(e) => onPlanChange(item.id, { dropAmount: Math.max(0, Number(e.target.value) || 0) })}
                className="w-14 rounded-md border border-border bg-background px-2 py-1 text-center text-foreground"
              />
              <Chip active={item.dropUnit === "percent"} onClick={() => onPlanChange(item.id, { dropUnit: "percent" })}>
                %
              </Chip>
              <Chip active={item.dropUnit === "kg"} onClick={() => onPlanChange(item.id, { dropUnit: "kg" })}>
                kg
              </Chip>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="w-full">Séries touchées</span>
              <Chip active={item.dropScope === "last"} onClick={() => onPlanChange(item.id, { dropScope: "last" })}>
                dernière
              </Chip>
              <Chip active={item.dropScope === "all"} onClick={() => onPlanChange(item.id, { dropScope: "all" })}>
                toutes
              </Chip>
            </div>
          </div>
        )}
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

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        "rounded-pill border px-2.5 py-0.5 text-xs font-semibold",
        active ? "border-accent bg-accent text-accent-foreground" : "border-border text-muted"
      )}
    >
      {children}
    </button>
  );
}
