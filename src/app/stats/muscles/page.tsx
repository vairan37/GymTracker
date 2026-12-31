import { requirePageUserId } from "@/lib/session";
import { MusclesOverview } from "@/components/stats/muscles/MusclesOverview";
import { MusclesDesk } from "@/components/stats/desktop/MusclesDesk";
import { DesktopSwitch } from "@/components/desktop/DesktopSwitch";

export default async function StatsMusclesPage() {
  await requirePageUserId();
  return <DesktopSwitch mobile={<MusclesOverview />} desktop={<MusclesDesk />} />;
}
