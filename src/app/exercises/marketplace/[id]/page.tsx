import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { headers } from "next/headers";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { isPhoneUserAgent } from "@/lib/server/device";
import { getMarketplaceExercise, listMarketplace } from "@/lib/server/marketplace";
import { MarketplaceSheet } from "@/components/marketplace/MarketplaceSheet";
import { MarketplaceDesk } from "@/components/marketplace/desktop/MarketplaceDesk";

export default async function MarketplaceExercisePage({ params }: PageProps<"/exercises/marketplace/[id]">) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) redirect("/login");
  const detail = await getMarketplaceExercise(prisma, userId, id);
  if (!detail) notFound();
  // On desktop the sheet opens beside the whole list, as with ?ex=.
  const phone = isPhoneUserAgent((await headers()).get("user-agent"));
  const cards = phone ? [] : await listMarketplace(prisma, userId, { sort: "popular" });

  return (
    <>
      <div className="lg:hidden">
        <div className="mx-auto max-w-lg px-4 pb-8">
          <div className="flex items-center gap-3 pt-4">
            <Link
              href="/exercises/marketplace"
              className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted"
            >
              <ArrowLeft className="h-4 w-4" /> Retour
            </Link>
          </div>
          <div className="mt-3">
            <MarketplaceSheet detail={detail} />
          </div>
        </div>
      </div>
      <div className="hidden lg:block">
        {!phone && <MarketplaceDesk cards={cards} selected={detail} explicit params={{}} />}
      </div>
    </>
  );
}
