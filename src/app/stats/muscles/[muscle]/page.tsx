import { requirePageUserId } from "@/lib/session";
import { notFound } from "next/navigation";
import { isMuscleSlug } from "@/lib/stats";
import { MuscleDetail } from "@/components/stats/muscles/MuscleDetail";
import { MusclesDesk } from "@/components/stats/desktop/MusclesDesk";
import { DesktopSwitch } from "@/components/desktop/DesktopSwitch";

export default async function StatsMusclePage({ params }: PageProps<"/stats/muscles/[muscle]">) {
  await requirePageUserId();
  const { muscle } = await params;
  // Slugs come from MUSCLE_GROUPS only; anything else is a 404.
  if (!isMuscleSlug(muscle)) notFound();
  return <DesktopSwitch mobile={<MuscleDetail muscle={muscle} />} desktop={<MusclesDesk selected={muscle} />} />;
}
