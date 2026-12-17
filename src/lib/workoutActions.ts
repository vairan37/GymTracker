// Workout actions shared by the phone and desktop views (browser only).
import { deleteWorkout, setTemplateOrder } from "@/lib/offline/writes";
import { syncNow } from "@/lib/offline/sync";
import type { WorkoutSummary } from "@/lib/workoutModel";

/** Asks, then deletes (on the device, synced later). True when the workout is gone. */
export async function confirmAndDeleteWorkout(w: WorkoutSummary): Promise<boolean> {
  const label = w.isTemplate ? "ce template" : "cette séance";
  if (!window.confirm(`Supprimer ${label} "${w.name}" ? C'est définitif.`)) return false;
  await deleteWorkout(w.id);
  return true;
}

/** Copies a workout as a new template (online). The copy's id, or null on failure. */
export async function duplicateAsTemplate(id: string): Promise<string | null> {
  const res = await fetch(`/api/workouts/${id}/duplicate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ asTemplate: true }),
  }).catch(() => null);
  if (!res?.ok) return null;
  const { workout } = await res.json();
  void syncNow(); // brings the copy to the lists
  return workout.id;
}

/** Saves the templates' order (also used on the home page). */
export async function saveTemplateOrder(ids: string[]): Promise<boolean> {
  try {
    await setTemplateOrder(ids);
    return true;
  } catch {
    return false;
  }
}
