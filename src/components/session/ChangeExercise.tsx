import { useState } from "react";
import { AlertDialog } from "radix-ui";
import { ExercisePicker } from "@/components/workouts/ExercisePicker";
import { zoneOfExercise } from "@/lib/exerciseLibrary";
import { useToast } from "@/components/system/ToastProvider";
import { changeSessionExercise } from "@/lib/offline/writes";
import { exerciseRowFor } from "@/lib/offline/catalog";
import type { ExerciseSummary } from "@/lib/types";
import { useBackClose } from "@/lib/useBackClose";

/**
 * « Modifier l'exercice »: changes the current exercise for this session only
 * (machine taken, broken, injury…), on the device, synced later. The picker
 * opens on the same muscle zone. With sets already done, they are erased, once
 * the user says yes.
 */
export function ChangeExercise({
  workoutExerciseId,
  exercise,
  doneSets,
  sessionExerciseIds,
  onClose,
}: {
  workoutExerciseId: string;
  exercise: ExerciseSummary;
  doneSets: number;
  /** Exercises already in the session, not offered again. */
  sessionExerciseIds: readonly string[];
  onClose: () => void;
}) {
  const showToast = useToast();
  const [chosen, setChosen] = useState<ExerciseSummary | null>(null);
  useBackClose(chosen != null, () => setChosen(null));
  const [busy, setBusy] = useState(false);

  async function change(next: ExerciseSummary) {
    setBusy(true);
    try {
      await changeSessionExercise(workoutExerciseId, await exerciseRowFor(next));
      showToast(`Modifié : ${next.name}`);
      onClose();
    } catch {
      showToast("La modification a échoué");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ExercisePicker
        title={`Modifier : ${exercise.name}`}
        defaultZone={zoneOfExercise(exercise)}
        excludeIds={sessionExerciseIds}
        actionLabel="Prendre cet exercice"
        onClose={onClose}
        onAdd={(next) => {
          if (busy) return;
          if (doneSets > 0) setChosen(next);
          else void change(next);
        }}
      />

      <AlertDialog.Root open={chosen != null} onOpenChange={(open) => !open && setChosen(null)}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-[70] bg-black/40" />
          <AlertDialog.Content className="fixed left-1/2 top-1/2 z-[70] w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-background p-5 shadow-xl">
            <AlertDialog.Title className="font-heading text-lg font-bold">Modifier l&apos;exercice ?</AlertDialog.Title>
            <AlertDialog.Description className="mt-1 text-sm text-muted">
              {doneSets > 1
                ? `Les ${doneSets} séries faites sur ${exercise.name} seront effacées. Continuer ?`
                : `La série faite sur ${exercise.name} sera effacée. Continuer ?`}
            </AlertDialog.Description>
            <div className="mt-4 flex flex-col gap-2">
              <AlertDialog.Action
                disabled={busy}
                onClick={() => chosen && void change(chosen)}
                className="rounded-full border border-red-500/40 py-2.5 text-sm font-semibold text-red-600 active:bg-red-500/10 disabled:opacity-50"
              >
                Oui, modifier
              </AlertDialog.Action>
              <AlertDialog.Cancel className="py-2 text-sm text-muted">Non</AlertDialog.Cancel>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  );
}
