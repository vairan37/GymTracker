import Link from "next/link";
import { X } from "lucide-react";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { DeskCard } from "@/components/desktop/DeskCard";
import { MarketplaceTabs } from "@/components/marketplace/MarketplaceTabs";
import type { MarketplaceCard as Card, MarketplaceDetail } from "@/lib/server/marketplace";
import { MarketplaceCard } from "../MarketplaceCard";
import { MarketplaceFilters } from "../MarketplaceFilters";
import { MarketplaceHelp } from "../MarketplaceHelp";
import { MarketplaceSheet } from "../MarketplaceSheet";

/** The marketplace URL with the current filters and `ex` selecting a sheet (null closes it). */
export function marketplaceHref(exerciseId: string | null, params: Record<string, string>): string {
  const next = new URLSearchParams(params);
  if (exerciseId) next.set("ex", exerciseId);
  else next.delete("ex");
  const qs = next.toString();
  return `/marketplace${qs ? `?${qs}` : ""}`;
}

/** Desktop marketplace: filters | grid of cards (equal heights) | the selected exercise's sheet. */
export function MarketplaceDesk({
  cards,
  selected,
  explicit,
  params,
}: {
  cards: Card[];
  selected: MarketplaceDetail | null;
  /** The sheet was chosen in the URL, not defaulted to the first card. */
  explicit: boolean;
  params: Record<string, string>;
}) {
  return (
    <div className="flex flex-col gap-4">
      <DesktopTopBar
        title="Marketplace"
        actions={
          <>
            <MarketplaceTabs variant="desktop" />
            <MarketplaceHelp />
          </>
        }
      />
      <div className="grid grid-cols-[minmax(0,1fr)_340px] items-start gap-4 xl:grid-cols-[270px_minmax(0,1fr)_360px] 2xl:grid-cols-[300px_minmax(0,1fr)_380px]">
        <DeskCard title="Filtres" className="hidden xl:block">
          <div className="mt-3">
            <MarketplaceFilters layout="column" />
          </div>
        </DeskCard>
        <DeskCard title="Exercices" aside={`${cards.length} exercice${cards.length !== 1 ? "s" : ""}`}>
          <div className="mt-3 xl:hidden">
            <MarketplaceFilters layout="column" />
          </div>
          {cards.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">Aucun exercice publié ne correspond.</p>
          ) : (
            <ul className="mt-3 grid auto-rows-fr grid-cols-1 gap-2 2xl:grid-cols-2">
              {cards.map((card) => (
                <li key={card.exerciseId}>
                  <MarketplaceCard
                    card={card}
                    href={marketplaceHref(card.exerciseId, params)}
                    selected={card.exerciseId === selected?.exerciseId}
                  />
                </li>
              ))}
            </ul>
          )}
        </DeskCard>
        <div className="sticky top-4">
          <DeskCard className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
            {selected ? (
              <>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Fiche</h2>
                  {explicit && (
                    <Link
                      href={marketplaceHref(null, params)}
                      scroll={false}
                      aria-label="Fermer la fiche"
                      className="rounded-[8px] p-1 text-muted hover:bg-surface"
                    >
                      <X className="h-4 w-4" />
                    </Link>
                  )}
                </div>
                <MarketplaceSheet
                  detail={selected}
                  imageClassName="aspect-square w-full rounded-2xl object-cover bg-surface"
                />
              </>
            ) : (
              <p className="py-10 text-center text-sm text-muted">Aucun exercice</p>
            )}
          </DeskCard>
        </div>
      </div>
    </div>
  );
}
