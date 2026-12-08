"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { Modal } from "./Modal";
import { MAX_PUBLISHED_LABEL } from "./constants";

/** The « i » of the marketplace: what it is, kept out of the page. */
export function MarketplaceHelp() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="À propos du marketplace"
        onClick={() => setOpen(true)}
        className="shrink-0 rounded-full border border-border p-2 text-muted active:bg-border"
      >
        <Info className="h-5 w-5" />
      </button>
      <Modal open={open} onOpenChange={setOpen} title="Marketplace">
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="font-semibold">Ajouter</dt>
            <dd className="text-muted">
              L&apos;exercice est copié dans ta bibliothèque. Ta copie ne change plus, même si son auteur le modifie ou le
              retire.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Publier</dt>
            <dd className="text-muted">
              Depuis un de tes exercices perso, avec une image envoyée en fichier. Visible avec ton pseudo, jamais ton
              e-mail. {MAX_PUBLISHED_LABEL} au plus.
            </dd>
          </div>
          <div>
            <dt className="font-semibold">Signaler</dt>
            <dd className="text-muted">Un exercice signalé par plusieurs personnes est retiré.</dd>
          </div>
        </dl>
      </Modal>
    </>
  );
}
