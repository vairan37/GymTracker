import { useState } from "react";
import { AlertDialog } from "radix-ui";
import { useLiveQuery } from "dexie-react-hooks";
import { useToast } from "@/components/system/ToastProvider";
import { loadTemplateReset } from "@/lib/offline/queries";
import { resetSessionToTemplate } from "@/lib/offline/writes";
import { useBackClose } from "@/lib/useBackClose";

/**
 * « Revenir à la séance type »: offered once the running session differs from
 * its template (exercises added, changed, removed, moved). Right away when no
 * done set would go; otherwise once the user says yes.
 */
export function useResetToTemplate(workoutId: string) {
  const showToast = useToast();
  const info = useLiveQuery(() => loadTemplateReset(workoutId), [workoutId]);
  const [confirming, setConfirming] = useState(false);
  useBackClose(confirming, () => setConfirming(false));
  const [busy, setBusy] = useState(false);
  const lostSets = info?.lostSets ?? 0;

  async function reset() {
    setBusy(true);
    try {
      await resetSessionToTemplate(workoutId);
      showToast("Séance remise par défaut");
    } catch {
      showToast("Impossible de revenir à la séance type");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  /** Null while the session matches its template (or has none): nothing to offer. */
  const request = info?.reset.changed
    ? () => {
        if (busy) return;
        if (lostSets > 0) setConfirming(true);
        else void reset();
      }
    : null;

  const dialog = (
    <AlertDialog.Root open={confirming} onOpenChange={setConfirming}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[70] bg-black/40" />
        <AlertDialog.Content className="fixed left-1/2 top-1/2 z-[70] w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-border bg-background p-5 shadow-xl">
          <AlertDialog.Title className="font-heading text-lg font-bold">Revenir à la séance type ?</AlertDialog.Title>
          <AlertDialog.Description className="mt-1 text-sm text-muted">
            {lostSets > 1
              ? `${lostSets} séries faites sur des exercices ajoutés ou modifiés seront effacées. Continuer ?`
              : "1 série faite sur un exercice ajouté ou modifié sera effacée. Continuer ?"}
          </AlertDialog.Description>
          <div className="mt-4 flex flex-col gap-2">
            <AlertDialog.Action
              disabled={busy}
              onClick={(e) => {
                e.preventDefault();
                void reset();
              }}
              className="rounded-full border border-red-500/40 py-2.5 text-sm font-semibold text-red-600 active:bg-red-500/10 disabled:opacity-50"
            >
              Oui, revenir
            </AlertDialog.Action>
            <AlertDialog.Cancel className="py-2 text-sm text-muted">Non</AlertDialog.Cancel>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );

  return { request, dialog };
}
