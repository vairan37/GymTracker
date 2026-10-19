import { ExerciseDetail } from "@/components/stats/exercises/ExerciseDetail";

export default async function StatsExercisePage({ params }: PageProps<"/stats/exercices/[id]">) {
  const { id } = await params;
  return <ExerciseDetail exerciseId={id} />;
}
