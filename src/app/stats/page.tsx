import { requirePageUserId } from "@/lib/session";
import { StatsDashboard } from "@/components/stats/dashboard/StatsDashboard";
import { ExercisesDesk } from "@/components/stats/desktop/ExercisesDesk";
import { DesktopSwitch } from "@/components/desktop/DesktopSwitch";

// Desktop has no « Aperçu » (the home page plays that part): /stats shows Exercices there.
export default async function StatsPage() {
  await requirePageUserId();
  return <DesktopSwitch mobile={<StatsDashboard />} desktop={<ExercisesDesk />} />;
}
