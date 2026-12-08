"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Store } from "lucide-react";
import { useToast } from "@/components/system/ToastProvider";
import { DisplayNameField } from "@/components/account/DisplayNameField";
import type { PublicationStatus } from "@/lib/server/marketplace";
import { Modal } from "./Modal";
import { addsLabel } from "./labels";

type Ask = { kind: "pseudo" } | { kind: "similar"; similarTo: string } | { kind: "url_image" };

/** Publish / unpublish on the user's own custom exercise; absent on a copy from the marketplace. */
export function PublishToggle({ exerciseId, status }: { exerciseId: string; status: PublicationStatus }) {
  const router = useRouter();
  const showToast = useToast();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);

  if (status.isCopy) return null;

  async function publish(force = false) {
    setBusy(true);
    try {
      const res = await fetch(`/api/exercises/${exerciseId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setAsk(null);
        showToast("Publié sur le marketplace");
        router.refresh();
      } else if (data.reason === "no_display_name") setAsk({ kind: "pseudo" });
      else if (data.reason === "similar") setAsk({ kind: "similar", similarTo: data.similarTo });
      else if (data.reason === "url_image") setAsk({ kind: "url_image" });
      else showToast(data.error ?? "La publication a échoué. Réessaie.");
    } catch {
      showToast("La publication a échoué. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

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
    <div className="mt-2">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => (status.published ? unpublish() : publish())}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-border bg-surface py-2 text-sm font-medium disabled:opacity-50"
        >
          <Store className="h-4 w-4" /> {status.published ? "Dépublier" : "Publier"}
        </button>
        {status.published && (
          <Link
            href={`/exercises/marketplace/${exerciseId}`}
            className="flex-1 truncate text-center text-sm text-muted"
          >
            {status.hidden ? "Masqué" : "Publié"} · {addsLabel(status.adds)}
          </Link>
        )}
      </div>

      <Modal open={ask?.kind === "pseudo"} onOpenChange={(o) => !o && setAsk(null)} title="Choisis un pseudo">
        <p className="mb-3 text-sm text-muted">Affiché sur tes exercices publiés.</p>
        <DisplayNameField initial={status.displayName} autoFocus onSaved={(name) => name && publish()} />
      </Modal>

      <Modal
        open={ask?.kind === "similar"}
        onOpenChange={(o) => !o && setAsk(null)}
        title={ask?.kind === "similar" ? `Ressemble à « ${ask.similarTo} »` : ""}
      >
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setAsk(null)}
            className="flex-1 rounded-full border border-border py-2.5 text-sm font-semibold"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => publish(true)}
            disabled={busy}
            className="flex-1 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-foreground disabled:opacity-50"
          >
            Publier quand même
          </button>
        </div>
      </Modal>

      <Modal open={ask?.kind === "url_image"} onOpenChange={(o) => !o && setAsk(null)} title="Image à remplacer">
        <p className="text-sm text-muted">Remplace l&apos;image par un fichier pour publier.</p>
        <Link
          href={`/exercises/${exerciseId}/edit`}
          className="mt-4 block w-full rounded-full bg-accent py-2.5 text-center text-sm font-semibold text-accent-foreground"
        >
          Modifier l&apos;exercice
        </Link>
      </Modal>
    </div>
  );
}
