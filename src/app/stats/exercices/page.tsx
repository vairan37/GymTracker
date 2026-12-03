import { ExercisesList } from "@/components/stats/exercises/ExercisesList";
import { ExercisesDesk } from "@/components/stats/desktop/ExercisesDesk";
import { DesktopSwitch } from "@/components/desktop/DesktopSwitch";

export default function StatsExercisesPage() {
  return <DesktopSwitch mobile={<ExercisesList />} desktop={<ExercisesDesk />} />;
}
