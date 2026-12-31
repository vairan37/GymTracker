import { requirePageUserId } from "@/lib/session";
import { ExerciseDetail } from "@/components/stats/exercises/ExerciseDetail";
import { ExercisesDesk } from "@/components/stats/desktop/ExercisesDesk";
import { DesktopSwitch } from "@/components/desktop/DesktopSwitch";

export default async function StatsExercisePage({ params }: PageProps<"/stats/exercices/[id]">) {
  await requirePageUserId();
  const { id } = await params;
  return <DesktopSwitch mobile={<ExerciseDetail exerciseId={id} />} desktop={<ExercisesDesk selectedId={id} />} />;
}
