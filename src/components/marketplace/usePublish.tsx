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
import { requestPublish } from "./publishClient";

type Ask = { kind: "pseudo" } | { kind: "similar"; similarTo: string } | { kind: "url_image" };

/**
 * Publish / unpublish the user's own custom exercise. `dialogs` holds the
 * questions publishing may ask (pseudo, look-alike, pasted image url): render it.
 */
export function usePublish(exerciseId: string, status: PublicationStatus) {
  const router = useRouter();
  const showToast = useToast();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);

  async function publish(force = false) {
    setBusy(true);
    const res = await requestPublish(exerciseId, force);
    setBusy(false);
    if (res.ok) {
      setAsk(null);
      showToast("Publié sur le marketplace");
      router.refresh();
    } else if (res.reason === "no_display_name") setAsk({ kind: "pseudo" });
    else if (res.reason === "similar" && "similarTo" in res) setAsk({ kind: "similar", similarTo: res.similarTo });
    else if (res.reason === "url_image") setAsk({ kind: "url_image" });
    else showToast(res.error);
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

  const dialogs = (
    <>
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
    </>
  );

  return { publish: () => publish(), unpublish, busy, dialogs };
}

/** « Publié · 3 ajouts » (or « Masqué ») under a published exercise's title, opening its marketplace sheet. */
export function PublicationLine({ exerciseId, status }: { exerciseId: string; status: PublicationStatus }) {
  if (!status.published) return null;
  return (
    <Link href={`/marketplace/${exerciseId}`} className={status.hidden ? "text-sm text-red-500" : "text-sm text-muted"}>
      {status.hidden ? "Masqué" : "Publié"} · {addsLabel(status.adds)}
    </Link>
  );
}

/** The bottom-of-page button on the user's own exercise: Publier sur le marketplace, or Dépublier. Absent on a copy. */
export function PublishButton({ exerciseId, status }: { exerciseId: string; status: PublicationStatus }) {
  const { publish, unpublish, busy, dialogs } = usePublish(exerciseId, status);
  if (status.isCopy) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => (status.published ? unpublish() : publish())}
        disabled={busy}
        className={
          status.published
            ? "flex w-full items-center justify-center gap-1.5 rounded-full border border-border bg-surface py-2.5 text-sm font-semibold disabled:opacity-50"
            : "flex w-full items-center justify-center gap-1.5 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-foreground active:scale-[0.98] transition-transform disabled:opacity-50"
        }
      >
        <Store className="h-4 w-4" /> {status.published ? "Dépublier" : "Publier sur le marketplace"}
      </button>
      {dialogs}
    </>
  );
}
