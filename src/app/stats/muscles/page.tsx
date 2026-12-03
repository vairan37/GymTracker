import { MusclesOverview } from "@/components/stats/muscles/MusclesOverview";
import { MusclesDesk } from "@/components/stats/desktop/MusclesDesk";
import { DesktopSwitch } from "@/components/desktop/DesktopSwitch";

export default function StatsMusclesPage() {
  return <DesktopSwitch mobile={<MusclesOverview />} desktop={<MusclesDesk />} />;
}
