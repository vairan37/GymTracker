import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/server/admin";
import { listFeatureRequests } from "@/lib/server/feedback";
import { feedbackFiltersSchema } from "@/lib/feedback/schema";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { RequestFilters } from "@/components/admin/RequestFilters";
import { RequestCard } from "@/components/admin/RequestCard";

export const metadata: Metadata = { title: "Demandes d'évolution" };

export default async function AdminRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await requireAdmin())) notFound();

  const filters = feedbackFiltersSchema.parse(await searchParams);
  const requests = await listFeatureRequests(prisma, filters);

  return (
    <div className="mx-auto max-w-lg px-4 pb-8 lg:max-w-3xl lg:px-0">
      <div className="hidden lg:block">
        <DesktopTopBar title="Demandes d'évolution" subtitle={`${requests.length} demande(s)`} />
      </div>
      <h1 className="pt-4 text-xl font-heading font-bold lg:hidden">Demandes d&apos;évolution</h1>
      <RequestFilters filters={filters} />
      {requests.length === 0 ? (
        <p className="mt-8 text-center text-sm text-muted">Aucune demande.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {requests.map((r) => (
            <li key={r.id}>
              <RequestCard request={r} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
