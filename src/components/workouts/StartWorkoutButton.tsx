"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { openSession, startSession } from "@/lib/offline/startSession";

/**
 * Starting a template copies it into a fresh, unlogged session on the
 * device (set logs never carry over), offline included, so logging against
 * it never pollutes the reusable template. Resuming an existing dated
 * session just navigates straight to it.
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
      const id = isTemplate ? await startSession(workoutId) : workoutId;
      if (!id) throw new Error("template not on this device");
      openSession(id, router.push);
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
