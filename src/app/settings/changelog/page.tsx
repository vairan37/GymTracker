import { requirePageUserId } from "@/lib/session";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CHANGELOG } from "@/lib/changelog";
import { ChangelogList } from "@/components/changelog/ChangelogList";
import { ChangelogDesk } from "@/components/changelog/ChangelogDesk";

export const metadata: Metadata = {
  title: "Notes de mise à jour — GymTracker",
};

export default async function ChangelogPage() {
  await requirePageUserId();
  return (
    <>
    <div className="hidden lg:block">
      <ChangelogDesk entries={CHANGELOG} />
    </div>
    <div className="lg:hidden">
    <div className="mx-auto max-w-lg px-4 pb-8">
      <div className="flex items-center gap-3 pt-4">
        <Link
          href="/settings"
          className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted"
        >
          <ArrowLeft className="h-4 w-4" /> Retour
        </Link>
        <h1 className="text-lg font-heading font-bold">Notes de mise à jour</h1>
      </div>
      <div className="mt-6">
        <ChangelogList entries={CHANGELOG} />
      </div>
    </div>
    </div>
    </>
  );
}
