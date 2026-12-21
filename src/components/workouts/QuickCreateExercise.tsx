"use client";

import { useState } from "react";
import clsx from "clsx";
import { ArrowLeft, Plus, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { EQUIPMENT_OPTIONS, MUSCLE_GROUP_OPTIONS } from "@/lib/customExercises";
import { quickCreateDefaults } from "@/lib/quickCreate";
import { secondaryMusclesOf } from "@/lib/templates";
import type { PickerFilters } from "@/lib/pickerFilters";
import type { ExerciseSummary } from "@/lib/types";
import { useBackClose } from "@/lib/useBackClose";
import { invalidateCatalog } from "@/lib/offline/catalog";

/** The « + Créer « … » » line under the picker's results. */
export function QuickCreateRow({ q, onClick, compact = false }: { q: string; onClick: () => void; compact?: boolean }) {
  const name = q.trim();
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border font-medium text-muted active:bg-border",
        compact ? "py-2 text-[13px]" : "py-3 text-sm"
      )}
    >
      <Plus className="h-4 w-4 shrink-0" />
      <span className="truncate">{name ? `Créer « ${name} »` : "Créer un exercice"}</span>
    </button>
  );
}

/**
 * Creates a custom exercise from the picker without leaving it: name (the
 * search), muscle group and equipment, the rest (picture, steps) later from
 * its page. Full screen on a phone, a dialog on desktop.
 */
export function QuickCreateExercise({
  q,
  filters,
  layout,
  onCreated,
  onClose,
}: {
  q: string;
  filters: PickerFilters;
  layout: "screen" | "dialog";
  onCreated: (exercise: ExerciseSummary) => void;
  onClose: () => void;
}) {
  useBackClose(true, onClose);
  const [draft, setDraft] = useState(() => quickCreateDefaults(q, filters));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = draft.name.trim().length >= 2 && draft.muscleGroup != null && draft.equipment != null;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    // React bubbles through the dialog's portal: never submit an enclosing form (desktop new workout).
    e.stopPropagation();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("name", draft.name.trim());
      form.set("muscleGroup", draft.muscleGroup!);
      form.set("equipment", draft.equipment!);
      form.set("instructions", "");
      form.set("imageUrl", "");
      const res = await fetch("/api/exercises", { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "La création a échoué. Réessaie.");
        return;
      }
      void invalidateCatalog();
      const got = await fetch(`/api/exercises/${data.exerciseId}`).then((r) => r.json());
      const ex = got.exercise;
      onCreated({
        id: ex.id,
        name: ex.name,
        category: ex.category,
        bodyPart: ex.bodyPart,
        equipment: ex.equipment,
        target: ex.target,
        image: ex.image ?? "",
        isCustom: true,
        fromMarket: false,
        secondaryMuscles: secondaryMusclesOf(ex.secondaryMuscles),
      });
    } catch {
      setError("Pas de connexion : l'exercice n'a pas été créé.");
    } finally {
      setBusy(false);
    }
  }

  const chips = <T extends string>(
    label: string,
    options: readonly { value: T; label: string }[],
    value: T | null,
    set: (v: T) => void
  ) => (
    <fieldset>
      <legend className="mb-1.5 text-xs font-semibold text-muted">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => set(o.value)}
            className={clsx(
              "rounded-full border px-3 py-1.5 text-sm font-medium",
              value === o.value ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface text-muted"
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );

  const body = (
    <form onSubmit={create} className="flex flex-col gap-4">
      <label className="block">
        <span className="mb-1.5 block text-xs font-semibold text-muted">Nom</span>
        <input
          value={draft.name}
          onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
          maxLength={80}
          autoFocus={!draft.name}
          className="w-full rounded-xl border border-border bg-surface px-3.5 py-2.5"
        />
      </label>
      {chips("Groupe musculaire", MUSCLE_GROUP_OPTIONS, draft.muscleGroup, (muscleGroup) => setDraft((d) => ({ ...d, muscleGroup })))}
      {chips("Équipement", EQUIPMENT_OPTIONS, draft.equipment, (equipment) => setDraft((d) => ({ ...d, equipment })))}
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={!ready || busy}
        className="w-full rounded-full bg-accent py-3 font-semibold text-accent-foreground disabled:opacity-50"
      >
        {busy ? "Création…" : "Créer et ajouter"}
      </button>
    </form>
  );

  if (layout === "dialog") {
    return (
      <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/40" />
          <Dialog.Content
            aria-describedby={undefined}
            className="fixed left-1/2 top-1/2 z-[70] max-h-[85dvh] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border bg-background p-5 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <Dialog.Title className="font-heading text-lg font-bold">Nouvel exercice</Dialog.Title>
              <Dialog.Close aria-label="Fermer" className="rounded-full p-1 text-muted active:bg-border">
                <X className="h-5 w-5" />
              </Dialog.Close>
            </div>
            {body}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-background">
      <div className="flex items-center gap-3 border-b border-border p-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <button
          type="button"
          onClick={onClose}
          className="flex shrink-0 items-center gap-1 rounded-full border border-border px-3 py-2 text-sm text-muted"
        >
          <ArrowLeft className="h-4 w-4" /> Retour
        </button>
        <h2 className="font-heading text-lg font-bold">Nouvel exercice</h2>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pt-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">{body}</div>
    </div>
  );
}
