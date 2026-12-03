import { SessionsOverview } from "@/components/stats/sessions/SessionsOverview";
import { SessionsDesk } from "@/components/stats/desktop/SessionsDesk";
import { DesktopSwitch } from "@/components/desktop/DesktopSwitch";

export default function StatsSessionsPage() {
  return <DesktopSwitch mobile={<SessionsOverview />} desktop={<SessionsDesk />} />;
}
