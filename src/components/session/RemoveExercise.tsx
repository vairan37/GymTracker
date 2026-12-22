import { useState } from "react";
import { AlertDialog } from "radix-ui";
import { useToast } from "@/components/system/ToastProvider";
import { removeSessionExercise } from "@/lib/offline/writes";
import type { ExerciseSummary } from "@/lib/types";
import { useBackClose } from "@/lib/useBackClose";

/**
 * « Retirer de la séance »: removes the exercise from the running session,
 * on the device (synced later). Right away when nothing is logged on it;
 * with sets done, once the user says yes, since they are erased with it.
 */
export function useRemoveExercise({
  workoutExerciseId,
  exercise,
  doneSets,
}: {
  workoutExerciseId: string;
  exercise: ExerciseSummary;
  doneSets: number;
}) {
  const showToast = useToast();
  const [confirming, setConfirming] = useState(false);
  useBackClose(confirming, () => setConfirming(false));
  const [busy, setBusy] = useState(false);

  async function remove() {
    setBusy(true);
    try {
      await removeSessionExercise(workoutExerciseId);
      showToast(`${exercise.name} retiré`);
    } catch {
      showToast("Le retrait a échoué");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  const request = () => {
    if (busy) return;
    if (doneSets > 0) setConfirming(true);
    else void remove();
  };

  const dialog = (
    <AlertDialog.Root open={confirming} onOpenChange={setConfirming}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[70] bg-black/40" />
        <AlertDialog.Content className="fixed left-1/2 top-1/2 z-[70] w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-background p-5 shadow-xl">
          <AlertDialog.Title className="font-heading text-lg font-bold">Retirer l&apos;exercice ?</AlertDialog.Title>
          <AlertDialog.Description className="mt-1 text-sm text-muted">
            {doneSets > 1
              ? `Les ${doneSets} séries faites sur ${exercise.name} seront effacées. Continuer ?`
              : `La série faite sur ${exercise.name} sera effacée. Continuer ?`}
          </AlertDialog.Description>
          <div className="mt-4 flex flex-col gap-2">
            <AlertDialog.Action
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void remove();
              }}
              className="rounded-full border border-red-500/40 py-2.5 text-sm font-semibold text-red-600 active:bg-red-500/10 disabled:opacity-50"
            >
              Oui, retirer
            </AlertDialog.Action>
            <AlertDialog.Cancel className="py-2 text-sm text-muted">Non</AlertDialog.Cancel>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );

  return { request, dialog };
}
