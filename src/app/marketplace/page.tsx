import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { isPhoneUserAgent } from "@/lib/server/device";
import {
  getMarketplaceExercise,
  listMarketplace,
  parseMarketplaceFilters,
  type MarketplaceFilters as Filters,
} from "@/lib/server/marketplace";
import { MarketplaceTabs } from "@/components/marketplace/MarketplaceTabs";
import { MarketplaceFilters } from "@/components/marketplace/MarketplaceFilters";
import { MarketplaceCard } from "@/components/marketplace/MarketplaceCard";
import { MarketplaceHelp } from "@/components/marketplace/MarketplaceHelp";
import { MarketplaceDesk } from "@/components/marketplace/desktop/MarketplaceDesk";

/** The filters to keep in the desktop sheet links. */
function filterParams(f: Filters): Record<string, string> {
  const p: Record<string, string> = {};
  if (f.q) p.q = f.q;
  if (f.muscleGroup) p.muscleGroup = f.muscleGroup;
  if (f.equipment) p.equipment = f.equipment;
  if (f.sort === "recent") p.sort = "recent";
  return p;
}

export default async function MarketplacePage({ searchParams }: PageProps<"/marketplace">) {
  const userId = await requireUserId();
  if (!userId) redirect("/login");
  const sp = await searchParams;
  const filters = parseMarketplaceFilters(sp);
  const cards = await listMarketplace(prisma, userId, filters);

  // A phone never shows the desktop sheet: skip its query.
  const phone = isPhoneUserAgent((await headers()).get("user-agent"));
  const ex = typeof sp.ex === "string" ? sp.ex : null;
  const shownId = ex ?? cards[0]?.exerciseId ?? null;
  const selected = !phone && shownId ? await getMarketplaceExercise(prisma, userId, shownId) : null;

  return (
    <>
      <div className="lg:hidden">
        <div className="mx-auto max-w-lg px-4">
          <h1 className="sr-only">Marketplace</h1>
          <div className="flex items-center gap-2 pt-4">
            <MarketplaceTabs />
            <MarketplaceHelp />
          </div>
          <MarketplaceFilters />
          {cards.length === 0 ? (
            <p className="py-10 text-center text-muted">Aucun exercice publié ne correspond.</p>
          ) : (
            <ul className="space-y-2 pb-6">
              {cards.map((card) => (
                <li key={card.exerciseId}>
                  <MarketplaceCard card={card} href={`/marketplace/${card.exerciseId}`} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="hidden lg:block">
        {!phone && (
          <MarketplaceDesk cards={cards} selected={selected} explicit={ex != null} params={filterParams(filters)} />
        )}
      </div>
    </>
  );
}
