"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/system/ToastProvider";

/** Takes one of the user's exercises off the marketplace (copies already made stay). */
export function UnpublishButton({ exerciseId }: { exerciseId: string }) {
  const router = useRouter();
  const showToast = useToast();
  const [busy, setBusy] = useState(false);

  async function unpublish() {
    setBusy(true);
    try {
      const res = await fetch(`/api/exercises/${exerciseId}/publish`, { method: "DELETE" });
      showToast(res.ok ? "Retiré du marketplace" : "Le retrait a échoué. Réessaie.");
      if (res.ok) router.refresh();
    } catch {
      showToast("Le retrait a échoué. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={unpublish}
      disabled={busy}
      className="shrink-0 rounded-full border border-border px-3 py-1.5 text-sm text-muted disabled:opacity-50"
    >
      Dépublier
    </button>
  );
}
