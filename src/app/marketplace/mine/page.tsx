import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { MAX_PUBLISHED, listMyPublications } from "@/lib/server/marketplace";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { DeskCard } from "@/components/desktop/DeskCard";
import { MarketplaceTabs } from "@/components/marketplace/MarketplaceTabs";
import { MarketplaceHelp } from "@/components/marketplace/MarketplaceHelp";
import { MyPublications } from "@/components/marketplace/MyPublications";

export default async function MyPublicationsPage() {
  const userId = await requireUserId();
  if (!userId) redirect("/login");
  const items = await listMyPublications(prisma, userId);

  return (
    <>
      <div className="lg:hidden">
        <div className="mx-auto max-w-lg px-4 pb-6">
          <h1 className="sr-only">Mes publications</h1>
          <div className="flex items-center gap-2 py-4">
            <MarketplaceTabs />
            <MarketplaceHelp />
          </div>
          <MyPublications items={items} />
        </div>
      </div>
      <div className="hidden lg:flex lg:flex-col lg:gap-4">
        <DesktopTopBar
          title="Marketplace"
          actions={
            <>
              <MarketplaceTabs variant="desktop" />
              <MarketplaceHelp />
            </>
          }
        />
        <DeskCard title="Mes publications" aside={`${items.length} / ${MAX_PUBLISHED}`}>
          <div className="mt-3">
            <MyPublications items={items} grid />
          </div>
        </DeskCard>
      </div>
    </>
  );
}
