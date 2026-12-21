"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Plus } from "lucide-react";
import clsx from "clsx";
import { useToast } from "@/components/system/ToastProvider";
import type { ExerciseSummary } from "@/lib/types";
import { Modal } from "./Modal";
import { invalidateCatalog } from "@/lib/offline/catalog";

/**
 * Adds a marketplace exercise to the user's library. When they already have
 * a close name, asks for another one (prefilled with the original, selected).
 * `dialog` must be rendered for that question to show.
 */
export function useMarketplaceAdd({
  exerciseId,
  name,
  onAdded,
}: {
  exerciseId: string;
  name: string;
  onAdded: (data: { exerciseId: string; exercise: ExerciseSummary }) => void;
}) {
  const showToast = useToast();
  const [busy, setBusy] = useState(false);
  const [rename, setRename] = useState<{ similarTo: string; value: string; error: string | null } | null>(null);

  async function add(customName?: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/marketplace/${exerciseId}/add`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(customName === undefined ? {} : { name: customName }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        void invalidateCatalog();
        setRename(null);
        onAdded(data);
      } else if (data.reason === "similar") {
        setRename((r) => ({ similarTo: data.similarTo, value: r?.value ?? name, error: r ? data.error : null }));
      } else if (rename && data.reason === "invalid_name") {
        setRename({ ...rename, error: data.error });
      } else {
        showToast(data.error ?? "L'ajout a échoué. Réessaie.");
      }
    } catch {
      showToast("L'ajout a échoué. Réessaie.");
    } finally {
      setBusy(false);
    }
  }

  const dialog = (
    <Modal open={rename != null} onOpenChange={(open) => !open && setRename(null)} title="Choisis un autre nom">
      {rename && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            add(rename.value);
          }}
        >
          <p className="text-sm text-muted">Tu as déjà « {rename.similarTo} ».</p>
          <input
            aria-label="Nom"
            value={rename.value}
            onChange={(e) => setRename({ ...rename, value: e.target.value, error: null })}
            onFocus={(e) => e.currentTarget.select()}
            autoFocus
            maxLength={80}
            className="mt-3 w-full rounded-lg border border-border bg-surface px-3 py-2 text-base"
          />
          {rename.error && (
            <p role="alert" className="mt-1 text-sm text-red-500">
              {rename.error}
            </p>
          )}
          <button
            type="submit"
            disabled={busy}
            className="mt-4 w-full rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-foreground disabled:opacity-50"
          >
            Ajouter
          </button>
        </form>
      )}
    </Modal>
  );

  return { add: () => add(), busy, dialog };
}

/** The marketplace's add button (card icon or full-width on the sheet). */
export function AddButton({
  exerciseId,
  name,
  added,
  variant,
}: {
  exerciseId: string;
  name: string;
  added: boolean;
  variant: "icon" | "full";
}) {
  const router = useRouter();
  const showToast = useToast();
  const [newId, setNewId] = useState<string | null>(null);
  const { add, busy, dialog } = useMarketplaceAdd({
    exerciseId,
    name,
    onAdded: (data) => {
      setNewId(data.exerciseId);
      showToast("Ajouté à ta bibliothèque");
      router.refresh();
    },
  });
  const done = added || newId != null;

  if (variant === "icon") {
    return (
      <>
        <button
          type="button"
          onClick={() => add()}
          disabled={busy || done}
          aria-label={done ? `${name} est dans ta bibliothèque` : `Ajouter ${name} à ta bibliothèque`}
          className={clsx(
            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95",
            done ? "bg-accent-100 text-accent" : "bg-accent text-accent-foreground disabled:opacity-50"
          )}
        >
          {done ? <Check className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
        </button>
        {dialog}
      </>
    );
  }

  return (
    <>
      {done ? (
        <div className="flex items-center gap-2">
          <span className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-accent-100 py-2.5 text-sm font-semibold text-accent">
            <Check className="h-4 w-4" /> Dans ta bibliothèque
          </span>
          {newId && (
            <Link
              href={`/exercises/${newId}`}
              aria-label="Ouvrir ta copie"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border text-muted"
            >
              <ArrowRight className="h-5 w-5" />
            </Link>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => add()}
          disabled={busy}
          className="flex w-full items-center justify-center gap-1.5 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-foreground active:scale-[0.98] transition-transform disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> Ajouter à ma bibliothèque
        </button>
      )}
      {dialog}
    </>
  );
}
