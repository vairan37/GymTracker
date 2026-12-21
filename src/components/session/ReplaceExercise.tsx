import { useState } from "react";
import { isEffectivelyOffline } from "@/lib/offline/network";
import { AlertDialog } from "radix-ui";
import { ExercisePicker } from "@/components/workouts/ExercisePicker";
import { zoneOfExercise } from "@/lib/exerciseLibrary";
import { useToast } from "@/components/system/ToastProvider";
import { localDb } from "@/lib/offline/db";
import { syncNow } from "@/lib/offline/sync";
import type { ExerciseSummary } from "@/lib/types";
import { useBackClose } from "@/lib/useBackClose";

type Mode = "overwrite" | "keep";

/**
 * Swaps the current exercise for this session only (machine taken, broken,
 * injury…): pick another one, filtered on the same target muscle by default. With sets
 * already done, ask whether to keep them (the original stops there, the new
 * exercise follows with the remaining sets) or overwrite them.
 */
export function ReplaceExercise({
  workoutExerciseId,
  exercise,
  doneSets,
  sessionExerciseIds,
  onReplaced,
  onClose,
}: {
  workoutExerciseId: string;
  exercise: ExerciseSummary;
  doneSets: number;
  /** Exercises already in the session, not offered again. */
  sessionExerciseIds: readonly string[];
  /** The workout exercise to show next: the same one, or the one inserted after it. */
  onReplaced: (workoutExerciseId: string) => void;
  onClose: () => void;
}) {
  const showToast = useToast();
  const [chosen, setChosen] = useState<ExerciseSummary | null>(null);
  useBackClose(chosen != null, () => setChosen(null));
  const [busy, setBusy] = useState(false);

  async function replace(next: ExerciseSummary, mode: Mode) {
    if (isEffectivelyOffline()) {
      showToast("Connexion requise pour remplacer un exercice");
      return;
    }
    setBusy(true);
    try {
      // Overwrite: send pending sets first, so none reaches the server after
      // the swap and lands on the new exercise.
      if (mode === "overwrite") await syncNow();
      const res = await fetch(`/api/workout-exercises/${workoutExerciseId}/replace`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exerciseId: next.id, mode, doneSets }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(typeof data.error === "string" ? data.error : "Le remplacement a échoué");
        return;
      }
      if (mode === "overwrite") {
        await localDb.setLogs.where("workoutExerciseId").equals(workoutExerciseId).delete();
      }
      showToast(`Remplacé par ${next.name}`);
      onReplaced(data.workoutExerciseId);
      onClose();
    } catch {
      showToast("Le remplacement a échoué");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ExercisePicker
        title={`Remplacer : ${exercise.name}`}
        defaultZone={zoneOfExercise(exercise)}
        excludeIds={sessionExerciseIds}
        actionLabel="Remplacer par cet exercice"
        onClose={onClose}
        onAdd={(next) => {
          if (busy) return;
          if (doneSets > 0) setChosen(next);
          else void replace(next, "overwrite");
        }}
      />

      <AlertDialog.Root open={chosen != null} onOpenChange={(open) => !open && setChosen(null)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-[70] bg-black/40" />
          <AlertDialog.Content className="fixed left-1/2 top-1/2 z-[70] w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-background p-5 shadow-xl">
            <AlertDialog.Title className="font-heading text-lg font-bold">Séries déjà faites</AlertDialog.Title>
            <AlertDialog.Description className="mt-1 text-sm text-muted">
              {doneSets} série{doneSets > 1 ? "s" : ""} sur {exercise.name}. Tu les gardes ou tu les écrases avec{" "}
              {chosen?.name} ?
            </AlertDialog.Description>
            <div className="mt-4 flex flex-col gap-2">
              <AlertDialog.Action
                disabled={busy}
                onClick={() => chosen && void replace(chosen, "keep")}
                className="rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-foreground active:opacity-80 disabled:opacity-50"
              >
                Garder les séries faites
              </AlertDialog.Action>
              <AlertDialog.Action
                disabled={busy}
                onClick={() => chosen && void replace(chosen, "overwrite")}
                className="rounded-full border border-red-500/40 py-2.5 text-sm font-semibold text-red-600 active:bg-red-500/10 disabled:opacity-50"
              >
                Écraser les séries
              </AlertDialog.Action>
              <AlertDialog.Cancel className="py-2 text-sm text-muted">Annuler</AlertDialog.Cancel>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  );
}
