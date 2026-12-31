"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Pencil } from "lucide-react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { DeskCard } from "@/components/desktop/DeskCard";
import { UserAvatar } from "@/components/desktop/UserAvatar";
import { templateSummary } from "@/lib/stats";
import type { ExerciseSummary } from "@/lib/types";
import { createAddQueue, type AddQueue } from "@/lib/addQueue";
import { CATALOG_PREFIX, CatalogPanel, CatalogRowView } from "./CatalogPanel";
import { formatParisDate } from "@/lib/dates";
import { useWorkoutEditor } from "../useWorkoutEditor";
import type { WorkoutEditorData } from "../WorkoutEditor";
import { DeskExerciseCard } from "./DeskExerciseCard";
import { EditorSummary } from "./EditorSummary";

export const EDITOR_DROP_ID = "editor-drop";

function DropZone() {
  const { setNodeRef, isOver } = useDroppable({ id: EDITOR_DROP_ID });
  return (
    <div
      ref={setNodeRef}
      className={clsx(
        "rounded-[14px] border-2 border-dashed p-3.5 text-center text-xs text-muted transition-colors",
        isOver ? "border-accent text-accent" : "border-border",
      )}
    >
      Glisse un exercice du catalogue ici
    </div>
  );
}

/** The title, editable in place: Enter or leaving the field saves, Escape cancels. */
function EditableTitle({
  name,
  onRename,
}: {
  name: string;
  onRename: (name: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft == null) {
    return (
      <button
        onClick={() => setDraft(name)}
        className="flex min-w-0 items-center gap-2 text-left"
        aria-label={`Renommer ${name}`}
      >
        <h1 className="truncate font-heading text-[22px] font-bold">{name}</h1>
        <Pencil className="h-4 w-4 shrink-0 text-muted" />
      </button>
    );
  }
  return (
    <input
      autoFocus
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        onRename(draft);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setDraft(null);
      }}
      aria-label="Nom de la séance"
      className="w-full max-w-md rounded-[10px] bg-panel px-2 py-0.5 font-heading text-[22px] font-bold"
    />
  );
}

/** Desktop editor: catalogue (left), the workout's exercises (centre), summary and actions (right). */
export function WorkoutEditorDesk({ workout }: { workout: WorkoutEditorData }) {
  const editor = useWorkoutEditor(workout);
  const { items } = editor;
  // Adds from the catalogue go one at a time, each exercise once, and are greyed while saving.
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const latest = useRef({ add: editor.addExercise, items });
  useEffect(() => {
    latest.current = { add: editor.addExercise, items };
  });
  const presentIds = useMemo(
    () => new Set([...items.map((i) => i.exercise.id), ...pending]),
    [items, pending]
  );
  const queue = useRef<AddQueue<ExerciseSummary> | null>(null);
  function add(e: ExerciseSummary) {
    queue.current ??= createAddQueue<ExerciseSummary>(
      async (next) => {
        if (latest.current.items.some((i) => i.exercise.id === next.id)) return;
        await latest.current.add(next);
      },
      (next) => next.id,
      setPending
    );
    queue.current.enqueue(e);
  }
  // The catalogue exercise being dragged, shown in the overlay.
  const [dragged, setDragged] = useState<ExerciseSummary | null>(null);
  const summary = useMemo(
    () =>
      templateSummary(
        {
          id: workout.id,
          name: editor.name,
          exercises: items.map((i) => ({
            target: i.exercise.target,
            bodyPart: i.exercise.bodyPart,
            secondaryMuscles: i.exercise.secondaryMuscles ?? [],
            plannedSets: i.plannedSets,
            plannedSetType: i.plannedSetType,
            dropSteps: i.dropSteps,
            dropScope: i.dropScope,
            trackMode: i.trackMode,
            plannedDurationSec: i.plannedDurationSec,
            plannedDistanceKm: i.plannedDistanceKm,
          })),
        },
        workout.restSeconds,
      ),
    [items, editor.name, workout.id, workout.restSeconds],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  function handleDragStart({ active }: DragStartEvent) {
    const exercise = active.data.current?.exercise as ExerciseSummary | undefined;
    setDragged(String(active.id).startsWith(CATALOG_PREFIX) && exercise ? exercise : null);
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
    setDragged(null);
    if (!over) return;
    if (String(active.id).startsWith(CATALOG_PREFIX)) {
      // Dropped on the zone or on any exercise: added at the end.
      const exercise = active.data.current?.exercise as ExerciseSummary | undefined;
      if (exercise && !presentIds.has(exercise.id)) add(exercise);
      return;
    }
    if (over.id === EDITOR_DROP_ID) return;
    void editor.reorder(String(active.id), String(over.id));
  }

  const subtitle = workout.isTemplate
    ? "Séance type · enregistrée automatiquement"
    : workout.date
      ? formatParisDate(new Date(workout.date), {
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : null;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <EditableTitle
            name={editor.name}
            onRename={(n) => void editor.rename(n)}
          />
          {subtitle && <div className="text-[13px] text-muted">{subtitle}</div>}
        </div>
        <UserAvatar />
      </header>

      <DndContext
        id="workout-editor-desk"
        sensors={sensors}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDragged(null)}
      >
        <div className="grid grid-cols-[300px_minmax(0,1fr)] items-start gap-4 xl:grid-cols-[340px_minmax(0,1fr)_320px] 2xl:grid-cols-[380px_minmax(0,1fr)_360px]">
          <div className="flex flex-col gap-4">
            <CatalogPanel presentIds={presentIds} onAdd={add} />
            {/* Below xl the summary sits under the catalogue, so the exercises keep room. */}
            {summaryCard("xl:hidden")}
          </div>
          <DeskCard
            title="Exercices"
            aside={`${items.length}${items.length > 1 ? " · glisse pour réordonner" : ""}`}
          >
            <SortableContext
              items={items.map((i) => i.id)}
              strategy={verticalListSortingStrategy}
            >
              <ul className="mt-3 flex flex-col gap-2">
                {items.map((item) => (
                  <DeskExerciseCard
                    key={item.id}
                    item={item}
                    onPlanChange={editor.updatePlan}
                    onRemove={editor.removeExercise}
                  />
                ))}
              </ul>
            </SortableContext>
            <div className="mt-2">
              <DropZone />
            </div>
          </DeskCard>
          {summaryCard("sticky top-4 hidden xl:flex")}
        </div>
        <DragOverlay>
          {dragged && (
            <ul className="w-[240px]">
              <CatalogRowView exercise={dragged} present={false} overlay />
            </ul>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );

  function summaryCard(className: string) {
    return (
      <EditorSummary
        className={className}
        summary={summary}
        workoutId={workout.id}
        isTemplate={workout.isTemplate}
        busy={editor.busy}
        deleting={editor.deleting}
        onStart={editor.startFromTemplate}
        onDuplicate={editor.duplicate}
        onDelete={editor.deleteWorkout}
      />
    );
  }
}
