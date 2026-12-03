"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { arrayMove } from "@dnd-kit/sortable";
import type { ExerciseSummary } from "@/lib/types";
import { pickSetPlan, type SetPlan } from "@/lib/sets";
import { confirmAndDeleteWorkout, duplicateAsTemplate } from "@/lib/workoutActions";
import type { WorkoutEditorData } from "./WorkoutEditor";

/** The workout editor's state and server calls, shared by the phone and desktop editors. */
export function useWorkoutEditor(workout: WorkoutEditorData) {
  const router = useRouter();
  const [items, setItems] = useState(workout.exercises);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState(workout.name);
  const [deleting, setDeleting] = useState(false);

  /** Saves a new name; empty or unchanged names are ignored. */
  async function rename(next: string) {
    const trimmed = next.trim();
    if (!trimmed || trimmed === name) return;
    setName(trimmed);
    await fetch(`/api/workouts/${workout.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: trimmed }),
    });
  }

  async function deleteWorkout() {
    setDeleting(true);
    if (await confirmAndDeleteWorkout({ id: workout.id, name, isTemplate: workout.isTemplate })) {
      router.push("/workouts");
    } else {
      setDeleting(false);
    }
  }

  async function addExercise(exercise: ExerciseSummary) {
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
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
    await fetch(`/api/workout-exercises/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    });
  }

  /** Moves an exercise onto another's place and saves the orders that changed. */
  async function reorder(activeId: string, overId: string) {
    if (activeId === overId) return;
    const oldIndex = items.findIndex((i) => i.id === activeId);
    const newIndex = items.findIndex((i) => i.id === overId);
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

  async function duplicate() {
    setBusy(true);
    const copyId = await duplicateAsTemplate(workout.id);
    setBusy(false);
    if (copyId) router.push(`/workouts/${copyId}`);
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

  return { items, name, busy, deleting, rename, deleteWorkout, addExercise, removeExercise, updatePlan, reorder, duplicate, startFromTemplate };
}
