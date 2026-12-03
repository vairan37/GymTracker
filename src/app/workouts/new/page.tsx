"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { parisTodayIso } from "@/lib/dates";

type CreationMode = "exercises" | "muscles";

export default function NewWorkoutPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  // Today in Paris: toISOString() would give the UTC date, i.e. yesterday
  // between midnight and 2 a.m.
  const [date, setDate] = useState(() => parisTodayIso());
  const [isTemplate, setIsTemplate] = useState(false);
  const [mode, setMode] = useState<CreationMode>("exercises");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/workouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          isTemplate,
          date: isTemplate ? null : new Date(date).toISOString(),
        }),
      });
      if (!res.ok) throw new Error("Échec de la création");
      const { workout } = await res.json();
      router.push(
        mode === "muscles" ? `/workouts/${workout.id}/suggest` : `/workouts/${workout.id}`
      );
    } catch {
      setError("Impossible de créer la séance. Réessaie.");
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 pb-8 lg:mt-4 lg:max-w-2xl lg:rounded-[18px] lg:bg-panel lg:px-[18px] lg:pb-[18px]">
      <h1 className="pt-4 text-xl font-heading font-bold">Nouvelle séance</h1>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <div>
          <label className="text-sm font-medium" htmlFor="name">
            Nom
          </label>
          <input
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Push A, Leg day..."
            autoFocus
            className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2.5"
          />
        </div>

        <label className="flex items-center gap-2 rounded-lg border border-border bg-surface p-3">
          <input
            type="checkbox"
            checked={isTemplate}
            onChange={(e) => setIsTemplate(e.target.checked)}
            className="h-5 w-5"
          />
          <span>
            <span className="block font-medium">Template réutilisable</span>
            <span className="block text-sm text-muted">
              Pas de date — tu la dupliqueras pour chaque séance réelle.
            </span>
          </span>
        </label>

        {!isTemplate && (
          <div>
            <label className="text-sm font-medium" htmlFor="date">
              Date
            </label>
            <input
              id="date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2.5"
            />
          </div>
        )}

        <div>
          <p className="text-sm font-medium">Comment veux-tu composer la séance ?</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode("muscles")}
              className={clsx(
                "rounded-xl border p-3 text-left",
                mode === "muscles"
                  ? "border-accent bg-accent/10"
                  : "border-border bg-surface"
              )}
            >
              <span className="block font-medium">Par muscles</span>
              <span className="block text-sm text-muted">
                Choisis les muscles, on te suggère des exercices.
              </span>
            </button>
            <button
              type="button"
              onClick={() => setMode("exercises")}
              className={clsx(
                "rounded-xl border p-3 text-left",
                mode === "exercises"
                  ? "border-accent bg-accent/10"
                  : "border-border bg-surface"
              )}
            >
              <span className="block font-medium">Par exercices</span>
              <span className="block text-sm text-muted">
                Tu choisis chaque exercice toi-même.
              </span>
            </button>
          </div>
        </div>

        {error && <p className="text-sm text-red-500">{error}</p>}

        <button
          type="submit"
          disabled={!name.trim() || submitting}
          className="w-full rounded-full bg-accent py-3 font-medium text-accent-foreground disabled:opacity-50"
        >
          {submitting
            ? "Création..."
            : mode === "muscles"
              ? "Créer et choisir les muscles"
              : "Créer et ajouter des exercices"}
        </button>
      </form>
    </div>
  );
}
