"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  arrayMove,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { ExercisePicker } from "./ExercisePicker";
import { SortableExerciseItem } from "./SortableExerciseItem";
import type { ExerciseSummary } from "@/lib/types";
import { pickSetPlan, type SetPlan } from "@/lib/sets";
import { formatParisDate } from "@/lib/dates";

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
};

export function WorkoutEditor({ workout }: { workout: WorkoutEditorData }) {
  const router = useRouter();
  const [items, setItems] = useState(workout.exercises);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(workout.name);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(workout.name);
  const [deleting, setDeleting] = useState(false);

  async function saveName() {
    const trimmed = nameDraft.trim();
    setEditingName(false);
    if (!trimmed || trimmed === name) {
      setNameDraft(name);
      return;
    }
    setName(trimmed);
    await fetch(`/api/workouts/${workout.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });
  }

  async function deleteWorkout() {
    const label = workout.isTemplate ? "ce template" : "cette séance";
    if (!window.confirm(`Supprimer ${label} "${name}" ? C'est définitif.`)) return;
    setDeleting(true);
    const res = await fetch(`/api/workouts/${workout.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/workouts");
    } else {
      setDeleting(false);
    }
  }

  async function addExercise(exercise: ExerciseSummary) {
    setPickerOpen(false);
    setBusy(true);
    const res = await fetch("/api/workout-exercises", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workoutId: workout.id,
        exerciseId: exercise.id,
        plannedSets: 3,
      }),
    });
    setBusy(false);
    if (res.ok) {
      const { workoutExercise } = await res.json();
      setItems((prev) => [
        ...prev,
        {
          id: workoutExercise.id,
          order: workoutExercise.order,
          ...pickSetPlan(workoutExercise),
          exercise,
        },
      ]);
    }
  }

  async function removeExercise(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    await fetch(`/api/workout-exercises/${id}`, { method: "DELETE" });
  }

  async function updatePlan(id: string, patch: Partial<SetPlan>) {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, ...patch } : i))
    );
    await fetch(`/api/workout-exercises/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } })
  );

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = items.findIndex((i) => i.id === active.id);
    const newIndex = items.findIndex((i) => i.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const reordered = arrayMove(items, oldIndex, newIndex);
    setItems(reordered);
    await Promise.all(
      reordered.map((item, i) =>
        item.order === i
          ? Promise.resolve()
          : fetch(`/api/workout-exercises/${item.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ order: i }),
            })
      )
    );
    setItems((prev) => prev.map((item, i) => ({ ...item, order: i })));
  }

  async function duplicateAsTemplate() {
    setBusy(true);
    const res = await fetch(`/api/workouts/${workout.id}/duplicate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ asTemplate: true }),
    });
    setBusy(false);
    if (res.ok) {
      const { workout: copy } = await res.json();
      router.push(`/workouts/${copy.id}`);
    }
  }

  async function startFromTemplate() {
    setBusy(true);
    const res = await fetch(`/api/workouts/${workout.id}/duplicate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ asTemplate: false, date: new Date().toISOString() }),
    });
    setBusy(false);
    if (res.ok) {
      const { workout: session } = await res.json();
      router.push(`/workouts/${session.id}/active`);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 lg:max-w-2xl pb-24">
      <div className="flex items-center justify-between pt-4">
        <div className="min-w-0 flex-1">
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
            disabled={deleting}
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

      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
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

      <div className="mt-3 flex gap-2">
        <button
          onClick={() => setPickerOpen(true)}
          className="flex-1 rounded-xl border border-dashed border-border py-3 text-sm font-medium text-muted"
        >
          + Ajouter un exercice
        </button>
        <Link
          href={`/workouts/${workout.id}/suggest`}
          className="flex-1 rounded-xl border border-dashed border-border py-3 text-center text-sm font-medium text-muted"
        >
          Suggérer par muscles
        </Link>
      </div>

      <div className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-0 right-0 z-30 mx-auto max-w-lg px-4 lg:bottom-4 lg:left-[calc(14rem+2rem)] lg:right-4 lg:max-w-2xl">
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
            disabled={busy}
            className="rounded-full border border-border bg-surface px-4 py-3 text-sm font-medium disabled:opacity-50"
          >
            Dupliquer
          </button>
        </div>
      </div>

      {pickerOpen && (
        <ExercisePicker onAdd={addExercise} onClose={() => setPickerOpen(false)} />
      )}
    </div>
  );
}
