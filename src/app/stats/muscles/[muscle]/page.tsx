import { notFound } from "next/navigation";
import { isMuscleSlug } from "@/lib/stats";
import { MuscleDetail } from "@/components/stats/muscles/MuscleDetail";

export default async function StatsMusclePage({ params }: PageProps<"/stats/muscles/[muscle]">) {
  const { muscle } = await params;
  // Slugs come from MUSCLE_GROUPS only; anything else is a 404.
  if (!isMuscleSlug(muscle)) notFound();
  return <MuscleDetail muscle={muscle} />;
}
