"use client";

import { useState } from "react";
import { Flag } from "lucide-react";
import { useToast } from "@/components/system/ToastProvider";
import { Modal } from "./Modal";

/** « Signaler » on another user's marketplace exercise, after a confirmation. */
export function ReportButton({ exerciseId }: { exerciseId: string }) {
  const showToast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function report() {
    setBusy(true);
    try {
      const res = await fetch(`/api/marketplace/${exerciseId}/report`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      showToast(res.ok ? "Signalement envoyé" : (data.error ?? "Le signalement a échoué. Réessaie."));
      if (res.ok) setOpen(false);
    } catch {
      showToast("Le signalement a échoué. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 text-sm text-muted"
      >
        <Flag className="h-4 w-4" /> Signaler
      </button>
      <Modal open={open} onOpenChange={setOpen} title="Signaler cet exercice ?">
        <p className="text-sm text-muted">Contenu inapproprié, faux ou dangereux.</p>
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex-1 rounded-full border border-border py-2.5 text-sm font-semibold"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={report}
            disabled={busy}
            className="flex-1 rounded-full bg-red-500 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            Signaler
          </button>
        </div>
      </Modal>
    </>
  );
}
