import { requirePageUserId } from "@/lib/session";
import { SessionsOverview } from "@/components/stats/sessions/SessionsOverview";
import { SessionsDesk } from "@/components/stats/desktop/SessionsDesk";
import { DesktopSwitch } from "@/components/desktop/DesktopSwitch";

export default async function StatsSessionsPage() {
  await requirePageUserId();
  return <DesktopSwitch mobile={<SessionsOverview />} desktop={<SessionsDesk />} />;
}
