"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Pencil, Trash2 } from "lucide-react";
import {
  DndContext,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { ExercisePicker } from "./ExercisePicker";
import { SortableExerciseItem } from "./SortableExerciseItem";
import type { ExerciseSummary } from "@/lib/types";
import type { SetPlan } from "@/lib/sets";
import { formatParisDate } from "@/lib/dates";
import { useWorkoutEditor } from "./useWorkoutEditor";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import { OfflineNotice } from "@/components/system/OfflineNotice";

export type WorkoutExerciseItem = SetPlan & {
  id: string;
  order: number;
  exercise: ExerciseSummary;
};

export type WorkoutEditorData = {
  id: string;
  name: string;
  date: string | null;
  isTemplate: boolean;
  exercises: WorkoutExerciseItem[];
  /** Rest between sets, for the estimated duration. */
  restSeconds: number;
};

export function WorkoutEditor({ workout, openPicker = false }: { workout: WorkoutEditorData; openPicker?: boolean }) {
  const editor = useWorkoutEditor(workout);
  const { items, name, busy, deleting, removeExercise, updatePlan, startFromTemplate } = editor;
  const router = useRouter();
  const online = useOnlineStatus();
  // Right after « Créer et ajouter des exercices ».
  const [pickerOpen, setPickerOpen] = useState(openPicker);
  // Tapped in the picker, request still running: already shown as added.
  const [adding, setAdding] = useState<string[]>([]);
  const addedIds = [...items.map((i) => i.exercise.id), ...adding];

  // Drop `?add=1` so a reload does not reopen the picker.
  useEffect(() => {
    if (openPicker) router.replace(`/workouts/${workout.id}`, { scroll: false });
  }, [openPicker, router, workout.id]);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(workout.name);

  async function saveName() {
    const trimmed = nameDraft.trim();
    setEditingName(false);
    if (!trimmed || trimmed === name) {
      setNameDraft(name);
      return;
    }
    await editor.rename(trimmed);
  }

  const deleteWorkout = editor.deleteWorkout;
  const duplicateAsTemplate = editor.duplicate;

  // The picker stays open: add several in a row, each one gets a ✓.
  async function addExercise(exercise: ExerciseSummary) {
    if (addedIds.includes(exercise.id)) return;
    setAdding((ids) => [...ids, exercise.id]);
    await editor.addExercise(exercise);
    setAdding((ids) => ids.filter((id) => id !== exercise.id));
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } })
  );

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over) return;
    await editor.reorder(String(active.id), String(over.id));
  }

  return (
    <div className="mx-auto max-w-lg px-4 pb-24">
      <div className="flex items-center justify-between pt-4">
        <div className="min-w-0 flex-1">
          <fieldset disabled={!online} className="contents">
          {editingName ? (
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={saveName}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
                if (e.key === "Escape") {
                  setNameDraft(name);
                  setEditingName(false);
                }
              }}
              className="w-full rounded-lg border border-border bg-surface px-2 py-1 text-xl font-semibold"
            />
          ) : (
            <button
              onClick={() => setEditingName(true)}
              className="flex items-center gap-1.5 truncate text-left"
            >
              <h1 className="truncate text-xl font-heading font-bold">{name}</h1>
              <Pencil className="h-3.5 w-3.5 shrink-0 text-muted" />
            </button>
          )}
          </fieldset>
          {workout.isTemplate ? (
            <p className="text-sm text-muted">Template</p>
          ) : workout.date ? (
            <p className="text-sm text-muted">
              {/* Paris on both the server and the browser render: no hydration mismatch. */}
              {formatParisDate(new Date(workout.date), { day: "numeric", month: "long", year: "numeric" })}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            aria-label="Supprimer"
            onClick={deleteWorkout}
            disabled={deleting || !online}
            className="rounded-full border border-border px-3 py-1.5 text-sm text-red-500 disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          <Link
            href="/workouts"
            className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted"
          >
            <ArrowLeft className="h-4 w-4" /> Séances
          </Link>
        </div>
      </div>

      {!online && <OfflineNotice>Hors ligne : modifier la séance demande une connexion. Tu peux la démarrer.</OfflineNotice>}

      <fieldset disabled={!online} className="contents">
      <DndContext id="workout-editor" sensors={sensors} onDragEnd={handleDragEnd}>
        <SortableContext
          items={items.map((i) => i.id)}
          strategy={verticalListSortingStrategy}
        >
          <ul className="mt-5 space-y-2">
            {items.map((item) => (
              <SortableExerciseItem
                key={item.id}
                item={item}
                onPlanChange={updatePlan}
                onRemove={removeExercise}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>

      <button
        onClick={() => setPickerOpen(true)}
        className="mt-3 w-full rounded-xl border border-dashed border-border py-3 text-sm font-medium text-muted"
      >
        + Ajouter un exercice
      </button>
      </fieldset>

      <div className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-0 right-0 z-30 mx-auto max-w-lg px-4">
        <div className="flex gap-2">
          {workout.isTemplate ? (
            <button
              onClick={startFromTemplate}
              disabled={busy || items.length === 0}
              className="flex-1 rounded-full bg-accent py-3 font-medium text-accent-foreground disabled:opacity-50"
            >
              Démarrer une séance
            </button>
          ) : (
            <Link
              href={`/workouts/${workout.id}/active`}
              className="flex-1 rounded-full bg-accent py-3 text-center font-medium text-accent-foreground"
            >
              Démarrer la séance
            </Link>
          )}
          <button
            onClick={duplicateAsTemplate}
            disabled={busy || !online}
            className="rounded-full border border-border bg-surface px-4 py-3 text-sm font-medium disabled:opacity-50"
          >
            Dupliquer
          </button>
        </div>
      </div>

      {pickerOpen && (
        <ExercisePicker addedIds={addedIds} onAdd={addExercise} onClose={() => setPickerOpen(false)} />
      )}
    </div>
  );
}
