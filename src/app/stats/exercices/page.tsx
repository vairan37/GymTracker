import { requirePageUserId } from "@/lib/session";
import { ExercisesList } from "@/components/stats/exercises/ExercisesList";
import { ExercisesDesk } from "@/components/stats/desktop/ExercisesDesk";
import { DesktopSwitch } from "@/components/desktop/DesktopSwitch";

export default async function StatsExercisesPage() {
  await requirePageUserId();
  return <DesktopSwitch mobile={<ExercisesList />} desktop={<ExercisesDesk />} />;
}
