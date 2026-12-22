import { useState } from "react";
import { ExercisePicker } from "@/components/workouts/ExercisePicker";
import { useToast } from "@/components/system/ToastProvider";
import { addSessionExercise } from "@/lib/offline/writes";
import { exerciseRowFor } from "@/lib/offline/catalog";
import type { ExerciseSummary } from "@/lib/types";

/**
 * « Ajouter un exercice »: inserts one into the running session right after
 * the one shown, on the device (synced later), and shows it.
 */
export function AddExercise({
  workoutId,
  afterWorkoutExerciseId,
  sessionExerciseIds,
  onAdded,
  onClose,
}: {
  workoutId: string;
  /** The exercise shown: the new one goes right after it. */
  afterWorkoutExerciseId: string;
  /** Exercises already in the session, not offered again. */
  sessionExerciseIds: readonly string[];
  /** The new workout exercise, to show it. */
  onAdded: (workoutExerciseId: string) => void;
  onClose: () => void;
}) {
  const showToast = useToast();
  const [busy, setBusy] = useState(false);

  async function add(next: ExerciseSummary) {
    if (busy) return;
    setBusy(true);
    try {
      const id = await addSessionExercise(workoutId, afterWorkoutExerciseId, await exerciseRowFor(next));
      showToast(`${next.name} ajouté`);
      onAdded(id);
      onClose();
    } catch {
      showToast("L'ajout a échoué");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ExercisePicker
      title="Ajouter à la séance"
      excludeIds={sessionExerciseIds}
      onClose={onClose}
      onAdd={(next) => void add(next)}
    />
  );
}
