"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { PrivacyPolicyContent, PRIVACY_LAST_UPDATED } from "./PrivacyPolicy";

/**
 * Privacy policy in a native modal <dialog>, so it can be read from a form
 * without navigating away. The dialog handles focus trapping and Escape.
 */
export function PrivacyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      // Tap on the backdrop (the dialog element itself, outside the panel) closes it.
      onClick={(e) => e.target === e.currentTarget && onClose()}
      aria-labelledby="privacy-dialog-title"
      className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-lg bg-background p-0 text-foreground shadow-xl backdrop:bg-black/50"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <h2 id="privacy-dialog-title" className="text-lg font-heading font-bold">
              Confidentialité
            </h2>
            <p className="text-xs text-muted">Dernière mise à jour : {PRIVACY_LAST_UPDATED}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="shrink-0 rounded-full border border-border p-2 text-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-4 pb-6">
          <PrivacyPolicyContent />
        </div>
      </div>
    </dialog>
  );
}
