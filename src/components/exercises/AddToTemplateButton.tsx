"use client";

import { useState } from "react";
import { useToast } from "@/components/system/ToastProvider";

export function AddToTemplateButton({
  exerciseId,
  template,
}: {
  exerciseId: string;
  template: { id: string; name: string } | null;
}) {
  const showToast = useToast();
  const [loading, setLoading] = useState(false);

  if (!template) {
    return (
      <p className="rounded-btn bg-surface p-3 text-center text-sm text-muted">
        Crée d&apos;abord un template pour pouvoir y ajouter cet exercice.
      </p>
    );
  }

  async function handleClick() {
    setLoading(true);
    try {
      const res = await fetch("/api/workout-exercises", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workoutId: template!.id, exerciseId, plannedSets: 3 }),
      });
      if (!res.ok) throw new Error("failed");
      showToast(`Ajouté à "${template!.name}"`);
    } catch {
      showToast("Impossible d'ajouter l'exercice");
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      className="w-full rounded-btn bg-accent py-3 text-center font-semibold text-accent-foreground disabled:opacity-50"
    >
      {loading ? "Ajout..." : `Ajouter à "${template.name}"`}
    </button>
  );
}
