"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";

/**
 * Starting a template duplicates it into a fresh, unlogged session first
 * (mirrors the existing /workouts/[id]/duplicate semantics: set logs never
 * carry over) so logging against it never pollutes the reusable template.
 * Resuming an existing dated session just navigates straight to it.
 */
export function StartWorkoutButton({
  workoutId,
  isTemplate,
  label,
  className,
}: {
  workoutId: string;
  isTemplate: boolean;
  label: string;
  className?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    setLoading(true);
    try {
      if (!isTemplate) {
        router.push(`/workouts/${workoutId}/active`);
        return;
      }
      const res = await fetch(`/api/workouts/${workoutId}/duplicate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ asTemplate: false, date: new Date().toISOString() }),
      });
      if (!res.ok) throw new Error("failed");
      const { workout } = await res.json();
      router.push(`/workouts/${workout.id}/active`);
    } catch {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handleClick}
      disabled={loading}
      className={clsx(
        "rounded-btn bg-accent-100 px-4 py-2 text-sm font-semibold text-accent-700 disabled:opacity-50",
        className
      )}
    >
      {loading ? "..." : label}
    </button>
  );
}
