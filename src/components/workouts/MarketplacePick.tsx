"use client";

import { useCallback, useEffect, useState } from "react";
import { NO_FILTERS, pickerFilterParams, type PickerFilters } from "@/lib/pickerFilters";
import { ArrowLeft, Info, Plus, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { MarketplaceSheet } from "@/components/marketplace/MarketplaceSheet";
import clsx from "clsx";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { CustomBadge } from "@/components/exercises/CustomBadge";
import { useToast } from "@/components/system/ToastProvider";
import { useMarketplaceAdd } from "@/components/marketplace/AddButton";
import { groupLine } from "@/components/marketplace/labels";
import type { MarketplaceCard, MarketplaceDetail } from "@/lib/server/marketplace";
import type { ExerciseSummary } from "@/lib/types";
import { useBackClose } from "@/lib/useBackClose";

/** Marketplace exercises matching a picker's search (none while it is empty). */
export function useMarketplaceSearch(q: string, filters: PickerFilters = NO_FILTERS) {
  const [cards, setCards] = useState<MarketplaceCard[]>([]);
  const query = q.trim();
  const params = new URLSearchParams({ ...(query ? { q: query } : {}), ...pickerFilterParams(filters) }).toString();

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      if (!params) return setCards([]);
      try {
        const res = await fetch(`/api/marketplace?${params}`, { signal: controller.signal });
        const data = await res.json();
        setCards(data.exercises ?? []);
      } catch {
        // aborted or offline — keep previous results
      }
    }, 250);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [params]);

  /** Once added it is in the library: no longer offered from the marketplace. */
  const drop = useCallback((exerciseId: string) => setCards((all) => all.filter((c) => c.exerciseId !== exerciseId)), []);
  return { cards: params ? cards : [], drop };
}

/** Not in the library yet: dashed accent outline, and a « + » even on phones (added rows have none). */
const STYLES = {
  // Phone picker (ExercisePicker).
  phone: {
    row: "gap-2 rounded-xl border border-dashed border-accent/60 bg-surface p-3",
    image: "h-12 w-12 rounded-lg bg-background",
    size: 48,
    sub: "text-sm",
  },
  // Desktop workout editor (CatalogPanel).
  panel: {
    row: "gap-2.5 rounded-xl border border-dashed border-accent/60 bg-surface p-2 text-[13px]",
    image: "h-9 w-9 rounded-[9px] bg-panel",
    size: 36,
    sub: "text-[11px]",
  },
  // Desktop « Nouvelle séance » list.
  pick: {
    row: "gap-3 rounded-xl border border-dashed border-accent/60 p-2.5 text-[13px] hover:bg-surface",
    image: "h-[52px] w-[52px] rounded-xl bg-surface",
    size: 52,
    sub: "text-[11px]",
  },
} as const;

/**
 * A marketplace exercise in a picker's list. A tap copies it into the
 * library (asking for another name on a clash) and hands the copy to `onAdd`;
 * « i » opens its sheet first, to check who made it and how.
 */
export function MarketplacePickRow({
  card,
  variant,
  onAdd,
}: {
  card: MarketplaceCard;
  variant: keyof typeof STYLES;
  onAdd: (exercise: ExerciseSummary) => void;
}) {
  const showToast = useToast();
  const style = STYLES[variant];
  const [sheetOpen, setSheetOpen] = useState(false);
  const { add, busy, dialog } = useMarketplaceAdd({
    exerciseId: card.exerciseId,
    name: card.name,
    onAdded: ({ exercise }) => {
      setSheetOpen(false);
      showToast("Ajouté à ta bibliothèque");
      onAdd(exercise);
    },
  });
  return (
    <>
      <div className={clsx("flex w-full items-center", style.row)}>
        <button
          type="button"
          onClick={add}
          disabled={busy}
          aria-label={`Ajouter ${card.name} depuis le marketplace`}
          className={clsx(
            "flex min-w-0 flex-1 items-center text-left transition-transform active:scale-[0.98] disabled:opacity-50",
            variant === "phone" ? "gap-3" : "gap-2.5"
          )}
        >
          <ExerciseImage src={card.image} alt="" size={style.size} className={clsx("shrink-0 object-cover", style.image)} />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className={clsx("truncate", variant === "pick" ? "font-semibold" : "font-medium")}>{card.name}</span>
              <CustomBadge market />
            </div>
            <span className={clsx("block truncate text-muted", style.sub)}>
              {groupLine(card.muscleGroup, card.equipment)} · {card.author}
            </span>
          </div>
          {variant === "panel" ? (
            <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
              <Plus className="h-4 w-4" />
            </span>
          ) : variant === "pick" ? (
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-accent-100 text-accent-700">
              <Plus className="h-3.5 w-3.5" />
            </span>
          ) : (
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
              <Plus className="h-4 w-4" />
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label={`Voir le détail de ${card.name}`}
          className={clsx(
            "shrink-0 text-muted",
            variant === "phone"
              ? "rounded-full border border-border px-3 py-2 text-sm"
              : "grid h-[26px] w-[26px] place-items-center rounded-lg hover:bg-panel"
          )}
        >
          <Info className="h-4 w-4" />
        </button>
      </div>
      {sheetOpen && (
        <MarketplacePickSheet
          exerciseId={card.exerciseId}
          layout={variant === "phone" ? "screen" : "dialog"}
          busy={busy}
          onAdd={add}
          onClose={() => setSheetOpen(false)}
        />
      )}
      {dialog}
    </>
  );
}

/**
 * The sheet of a marketplace exercise from a picker: everything the
 * marketplace shows (author, adds, instructions, report), with
 * « Ajouter cet exercice » adding it to the workout.
 */
function MarketplacePickSheet({
  exerciseId,
  layout,
  busy,
  onAdd,
  onClose,
}: {
  exerciseId: string;
  /** Full screen over the phone picker, a centred dialog on desktop. */
  layout: "screen" | "dialog";
  busy: boolean;
  onAdd: () => void;
  onClose: () => void;
}) {
  useBackClose(true, onClose);
  const [detail, setDetail] = useState<MarketplaceDetail | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/marketplace/${exerciseId}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`HTTP ${res.status}`))))
      .then((data) => setDetail(data.exercise))
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [exerciseId]);

  const body = !detail ? (
    <p className="mt-6 text-center text-muted">{failed ? "Impossible de charger le détail." : "Chargement..."}</p>
  ) : (
    <MarketplaceSheet
      detail={detail}
      imageClassName={layout === "dialog" ? "mx-auto aspect-square w-full max-w-64 rounded-2xl object-cover" : undefined}
      action={
        <button
          type="button"
          onClick={onAdd}
          disabled={busy}
          className="flex w-full items-center justify-center gap-1.5 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-foreground active:scale-[0.98] transition-transform disabled:opacity-50"
        >
          <Plus className="h-4 w-4" /> Ajouter cet exercice
        </button>
      }
    />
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
            <div className="flex justify-end">
              <Dialog.Title className="sr-only">{detail?.name ?? "Exercice du marketplace"}</Dialog.Title>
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
      <div className="flex items-center gap-2 border-b border-border p-3 pt-[calc(env(safe-area-inset-top)+0.75rem)]">
        <button
          type="button"
          onClick={onClose}
          className="flex shrink-0 items-center gap-1 rounded-full border border-border px-3 py-2 text-sm text-muted"
        >
          <ArrowLeft className="h-4 w-4" /> Retour
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">{body}</div>
    </div>
  );
}
