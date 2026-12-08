import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { listMarketplace, parseMarketplaceFilters } from "@/lib/server/marketplace";
import { ExerciseTabs } from "@/components/exercises/ExerciseTabs";
import { MarketplaceFilters } from "@/components/marketplace/MarketplaceFilters";
import { MarketplaceCard } from "@/components/marketplace/MarketplaceCard";
import { MarketplaceHelp } from "@/components/marketplace/MarketplaceHelp";

export default async function MarketplacePage({ searchParams }: PageProps<"/exercises/marketplace">) {
  const userId = await requireUserId();
  if (!userId) redirect("/login");
  const cards = await listMarketplace(prisma, userId, parseMarketplaceFilters(await searchParams));

  return (
    <div className="mx-auto max-w-lg px-4">
      <div className="flex items-center gap-2 pt-4">
        <ExerciseTabs />
        <MarketplaceHelp />
      </div>
      <MarketplaceFilters />
      {cards.length === 0 ? (
        <p className="py-10 text-center text-muted">Aucun exercice publié ne correspond.</p>
      ) : (
        <ul className="space-y-2 pb-6">
          {cards.map((card) => (
            <li key={card.exerciseId}>
              <MarketplaceCard card={card} href={`/exercises/marketplace/${card.exerciseId}`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
