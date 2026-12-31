import type { Metadata } from "next";
import { requirePageUserId } from "@/lib/session";
import { isFeedbackPageSlug } from "@/lib/feedback/constants";
import { FeedbackForm } from "@/components/feedback/FeedbackForm";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";

export const metadata: Metadata = { title: "Suggérer une amélioration" };

export default async function FeedbackPage({ searchParams }: { searchParams: Promise<{ page?: string | string[] }> }) {
  await requirePageUserId("/login?callbackUrl=/feedback");

  const { page } = await searchParams;
  const initialPage = isFeedbackPageSlug(page) ? page : "general";

  return (
    <div className="mx-auto max-w-lg px-4 pb-8 lg:max-w-2xl lg:px-0">
      <div className="hidden lg:block">
        <DesktopTopBar title="Suggérer une amélioration" subtitle="Une idée, un bug, une gêne : dis-le ici." />
      </div>
      <h1 className="pt-4 text-xl font-heading font-bold lg:hidden">Suggérer une amélioration</h1>
      <FeedbackForm initialPage={initialPage} />
    </div>
  );
}
