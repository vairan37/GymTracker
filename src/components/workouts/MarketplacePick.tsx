"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import clsx from "clsx";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { useToast } from "@/components/system/ToastProvider";
import { useMarketplaceAdd } from "@/components/marketplace/AddButton";
import { groupLine } from "@/components/marketplace/labels";
import type { MarketplaceCard } from "@/lib/server/marketplace";
import type { ExerciseSummary } from "@/lib/types";

/** Marketplace exercises matching a picker's search (none while it is empty). */
export function useMarketplaceSearch(q: string) {
  const [cards, setCards] = useState<MarketplaceCard[]>([]);
  const query = q.trim();

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      if (!query) return setCards([]);
      try {
        const res = await fetch(`/api/marketplace?${new URLSearchParams({ q: query })}`, { signal: controller.signal });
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
  }, [query]);

  /** Once added it is in the library: no longer offered from the marketplace. */
  const drop = useCallback((exerciseId: string) => setCards((all) => all.filter((c) => c.exerciseId !== exerciseId)), []);
  return { cards: query ? cards : [], drop };
}

/** Marks an exercise from the marketplace in the pickers (next to « Perso »). */
export function MarketBadge() {
  return (
    <span className="shrink-0 rounded-full border border-accent px-1.5 py-px font-sans text-[10px] font-semibold uppercase tracking-wide text-accent">
      Market
    </span>
  );
}

const STYLES = {
  // Phone picker (ExercisePicker).
  phone: {
    row: "gap-3 rounded-xl border border-border bg-surface p-3",
    image: "h-12 w-12 rounded-lg bg-background",
    size: 48,
    sub: "text-sm",
  },
  // Desktop workout editor (CatalogPanel).
  panel: {
    row: "gap-2.5 rounded-xl bg-surface p-2 text-[13px]",
    image: "h-9 w-9 rounded-[9px] bg-panel",
    size: 36,
    sub: "text-[11px]",
  },
  // Desktop « Nouvelle séance » list.
  pick: {
    row: "gap-3 rounded-xl p-2.5 text-[13px] hover:bg-surface",
    image: "h-[52px] w-[52px] rounded-xl bg-surface",
    size: 52,
    sub: "text-[11px]",
  },
} as const;

/**
 * A marketplace exercise in a picker's list. A tap copies it into the
 * library (asking for another name on a clash) and hands the copy to `onAdd`.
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
  const { add, busy, dialog } = useMarketplaceAdd({
    exerciseId: card.exerciseId,
    name: card.name,
    onAdded: ({ exercise }) => {
      showToast("Ajouté à ta bibliothèque");
      onAdd(exercise);
    },
  });
  return (
    <>
      <button
        type="button"
        onClick={add}
        disabled={busy}
        aria-label={`Ajouter ${card.name} depuis le marketplace`}
        className={clsx(
          "flex w-full items-center text-left transition-transform active:scale-[0.98] disabled:opacity-50",
          style.row
        )}
      >
        <ExerciseImage src={card.image} alt="" size={style.size} className={clsx("shrink-0 object-cover", style.image)} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className={clsx("truncate", variant === "pick" ? "font-semibold" : "font-medium")}>{card.name}</span>
            <MarketBadge />
          </div>
          <span className={clsx("block truncate text-muted", style.sub)}>
            {groupLine(card.muscleGroup, card.equipment)} · {card.author}
          </span>
        </div>
        {variant === "phone" ? (
          <Plus className="h-5 w-5 shrink-0 text-accent" />
        ) : variant === "panel" ? (
          <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
            <Plus className="h-4 w-4" />
          </span>
        ) : (
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-accent-100 text-accent-700">
            <Plus className="h-3.5 w-3.5" />
          </span>
        )}
      </button>
      {dialog}
    </>
  );
}
