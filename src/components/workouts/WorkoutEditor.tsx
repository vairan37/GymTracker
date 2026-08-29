"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ExercisePicker } from "./ExercisePicker";
import type { ExerciseSummary } from "@/lib/types";

export type WorkoutExerciseItem = {
  id: string;
  order: number;
  plannedSets: number;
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
          plannedSets: workoutExercise.plannedSets,
          exercise,
        },
      ]);
    }
  }

  async function removeExercise(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
    await fetch(`/api/workout-exercises/${id}`, { method: "DELETE" });
  }

  async function updatePlannedSets(id: string, plannedSets: number) {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, plannedSets } : i))
    );
    await fetch(`/api/workout-exercises/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plannedSets }),
    });
  }

  async function move(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const reordered = [...items];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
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
    <div className="mx-auto max-w-lg px-4 pb-24">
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
              <h1 className="truncate text-xl font-semibold">{name}</h1>
              <span className="shrink-0 text-sm text-muted">✎</span>
            </button>
          )}
          {workout.isTemplate ? (
            <p className="text-sm text-muted">Template</p>
          ) : workout.date ? (
            <p className="text-sm text-muted">
              {new Intl.DateTimeFormat("fr-FR", {
                day: "numeric",
                month: "long",
                year: "numeric",
              }).format(new Date(workout.date))}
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
            🗑
          </button>
          <Link
            href="/workouts"
            className="rounded-full border border-border px-3 py-1.5 text-sm text-muted"
          >
            ← Séances
          </Link>
        </div>
      </div>

      <ul className="mt-5 space-y-2">
        {items.map((item, index) => (
          <li
            key={item.id}
            className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3"
          >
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
                    updatePlannedSets(item.id, Number(e.target.value) || 1)
                  }
                  className="w-14 rounded-md border border-border bg-background px-2 py-1 text-center"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <button
                aria-label="Monter"
                onClick={() => move(index, -1)}
                disabled={index === 0}
                className="rounded-md border border-border px-2 py-0.5 text-sm disabled:opacity-30"
              >
                ↑
              </button>
              <button
                aria-label="Descendre"
                onClick={() => move(index, 1)}
                disabled={index === items.length - 1}
                className="rounded-md border border-border px-2 py-0.5 text-sm disabled:opacity-30"
              >
                ↓
              </button>
            </div>
            <button
              aria-label="Retirer"
              onClick={() => removeExercise(item.id)}
              className="shrink-0 rounded-md border border-border px-2 py-1 text-sm text-red-500"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>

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

      <div className="fixed bottom-20 left-0 right-0 z-30 mx-auto max-w-lg px-4">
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
