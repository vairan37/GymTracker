"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { confirmAndDeleteWorkout } from "@/lib/workoutActions";

export function DeleteWorkoutButton({
  workoutId,
  name,
  isTemplate,
}: {
  workoutId: string;
  name: string;
  isTemplate: boolean;
}) {
  const [busy, setBusy] = useState(false);

  async function handleDelete() {
    setBusy(true);
    // The list reads IndexedDB: the row goes away by itself.
    if (!(await confirmAndDeleteWorkout({ id: workoutId, name, isTemplate }))) setBusy(false);
  }

  return (
    <button
      aria-label="Supprimer"
      onClick={handleDelete}
      disabled={busy}
      className="shrink-0 rounded-full border border-border p-2 text-sm text-red-500 disabled:opacity-50"
    >
      <Trash2 className="h-4 w-4" />
    </button>
  );
}
