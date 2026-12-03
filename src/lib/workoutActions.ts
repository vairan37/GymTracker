// Workout actions shared by the phone and desktop views (browser only).

/** Asks, then deletes. True when the workout is gone. */
export async function confirmAndDeleteWorkout(w: { id: string; name: string; isTemplate: boolean }): Promise<boolean> {
  const label = w.isTemplate ? "ce template" : "cette séance";
  if (!window.confirm(`Supprimer ${label} "${w.name}" ? C'est définitif.`)) return false;
  const res = await fetch(`/api/workouts/${w.id}`, { method: "DELETE" });
  return res.ok;
}

/** Copies a workout as a new template. The copy's id, or null on failure. */
export async function duplicateAsTemplate(id: string): Promise<string | null> {
  const res = await fetch(`/api/workouts/${id}/duplicate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ asTemplate: true }),
  });
  if (!res.ok) return null;
  const { workout } = await res.json();
  return workout.id;
}

/** Saves the templates' order (also used on the home page). */
export async function saveTemplateOrder(ids: string[]): Promise<boolean> {
  try {
    const res = await fetch("/api/workouts/order", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
