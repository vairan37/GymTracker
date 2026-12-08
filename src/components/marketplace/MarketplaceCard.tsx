import Link from "next/link";
import clsx from "clsx";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import type { MarketplaceCard as Card } from "@/lib/server/marketplace";
import { AddButton } from "./AddButton";
import { addsLabel, groupLine } from "./labels";

/** One published exercise in the list: opens its sheet; + adds it straight away. */
export function MarketplaceCard({ card, href, selected }: { card: Card; href: string; selected?: boolean }) {
  return (
    <div
      className={clsx(
        "flex h-full items-center gap-3 rounded-xl border bg-surface p-3",
        selected ? "border-accent" : "border-border"
      )}
    >
      <Link href={href} scroll={false} className="flex min-w-0 flex-1 items-center gap-3">
        <ExerciseImage src={card.image} alt="" size={56} className="h-14 w-14 shrink-0 rounded-lg object-cover bg-background" />
        <div className="min-w-0">
          <p className="truncate font-medium">{card.name}</p>
          <p className="truncate text-sm text-muted">{groupLine(card.muscleGroup, card.equipment)}</p>
          <p className="truncate text-xs text-muted">
            {card.author} · {addsLabel(card.adds)}
          </p>
        </div>
      </Link>
      {card.mine ? (
        <span className="shrink-0 rounded-full bg-accent-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-accent-700">
          À toi
        </span>
      ) : (
        <AddButton exerciseId={card.exerciseId} name={card.name} added={card.added} variant="icon" />
      )}
    </div>
  );
}
