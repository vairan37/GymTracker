"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import clsx from "clsx";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { useToast } from "@/components/system/ToastProvider";
import { useMarketplaceAdd } from "@/components/marketplace/AddButton";
import { groupLine } from "@/components/marketplace/labels";
import type { MarketplaceCard } from "@/lib/server/marketplace";
import type { ExerciseSummary } from "@/lib/types";

/**
 * Published exercises matching the picker's search, under the library
 * results. A tap copies one into the library and hands the copy to `onAdd`.
 */
export function MarketplaceResults({
  q,
  onAdd,
  compact,
}: {
  q: string;
  onAdd: (exercise: ExerciseSummary) => void;
  /** Desktop panels: the size of their catalogue rows. */
  compact?: boolean;
}) {
  const [cards, setCards] = useState<MarketplaceCard[]>([]);
  const query = q.trim();

  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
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

  if (!query || cards.length === 0) return null;
  return (
    <section className={compact ? "mt-4" : "mt-5"}>
      <h2 className={clsx("mb-2 font-semibold uppercase tracking-wide text-muted", compact ? "text-[11px]" : "text-xs")}>
        Marketplace
      </h2>
      <ul className={compact ? "flex flex-col gap-1.5" : "space-y-2"}>
        {cards.map((card) => (
          <li key={card.exerciseId}>
            <MarketplaceRow
              card={card}
              compact={compact}
              onAdd={(exercise) => {
                // Now in the library: offered there, no longer here.
                setCards((all) => all.filter((c) => c.exerciseId !== card.exerciseId));
                onAdd(exercise);
              }}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function MarketplaceRow({
  card,
  compact,
  onAdd,
}: {
  card: MarketplaceCard;
  compact?: boolean;
  onAdd: (exercise: ExerciseSummary) => void;
}) {
  const showToast = useToast();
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
          compact ? "gap-2.5 rounded-xl bg-surface p-2 text-[13px]" : "gap-3 rounded-xl border border-border bg-surface p-3"
        )}
      >
        <ExerciseImage
          src={card.image}
          alt=""
          size={compact ? 36 : 48}
          className={clsx(
            "shrink-0 object-cover",
            compact ? "h-9 w-9 rounded-[9px] bg-panel" : "h-12 w-12 rounded-lg bg-background"
          )}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{card.name}</p>
          <p className={clsx("truncate text-muted", compact ? "text-[11px]" : "text-sm")}>
            {groupLine(card.muscleGroup, card.equipment)} · {card.author}
          </p>
        </div>
        {compact ? (
          <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">
            <Plus className="h-4 w-4" />
          </span>
        ) : (
          <Plus className="h-5 w-5 shrink-0 text-accent" />
        )}
      </button>
      {dialog}
    </>
  );
}
