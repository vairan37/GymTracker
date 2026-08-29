"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function DeleteWorkoutButton({
  workoutId,
  name,
  isTemplate,
}: {
  workoutId: string;
  name: string;
  isTemplate: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleDelete() {
    const label = isTemplate ? "ce template" : "cette séance";
    if (!window.confirm(`Supprimer ${label} "${name}" ? C'est définitif.`)) return;
    setBusy(true);
    const res = await fetch(`/api/workouts/${workoutId}`, { method: "DELETE" });
    if (res.ok) {
      router.refresh();
    } else {
      setBusy(false);
    }
  }

  return (
    <button
      aria-label="Supprimer"
      onClick={handleDelete}
      disabled={busy}
      className="shrink-0 rounded-full border border-border p-2 text-sm text-red-500 disabled:opacity-50"
    >
      🗑
      <p>Supprimer</p>
    </button>
  );
}
