import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { getMarketplaceExercise } from "@/lib/server/marketplace";
import { MarketplaceSheet } from "@/components/marketplace/MarketplaceSheet";

export default async function MarketplaceExercisePage({ params }: PageProps<"/exercises/marketplace/[id]">) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) redirect("/login");
  const detail = await getMarketplaceExercise(prisma, userId, id);
  if (!detail) notFound();

  return (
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
  );
}
