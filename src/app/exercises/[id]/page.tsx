import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Target, Dumbbell } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { visibleExercises } from "@/lib/server/customExercises";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { CustomBadge } from "@/components/exercises/CustomBadge";
import { AddToTemplateButton } from "@/components/exercises/AddToTemplateButton";
import { CustomExerciseActions } from "@/components/exercises/CustomExerciseActions";

export default async function ExerciseDetailPage({
  params,
}: PageProps<"/exercises/[id]">) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const [exercise, firstTemplate] = await Promise.all([
    prisma.exercise.findFirst({ where: { id, ...visibleExercises(userId) } }),
    prisma.workout.findFirst({
      where: { userId, isTemplate: true },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  if (!exercise) notFound();

  const secondaryMuscles = exercise.secondaryMuscles as string[];
  const steps = exercise.instructionStepsFr as string[];

  return (
    <div className="mx-auto max-w-lg px-4 pb-8">
      <div className="flex items-center gap-3 pt-4">
        <Link
          href="/exercises"
          className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted"
        >
          <ArrowLeft className="h-4 w-4" /> Retour
        </Link>
      </div>

      <div className="mt-3 overflow-hidden rounded-2xl border border-border bg-surface">
        <ExerciseImage src={exercise.gifUrl} alt={exercise.name} size={360} className="mx-auto h-72 w-72 object-contain" />
      </div>

      <h1 className="mt-4 flex items-center gap-2 text-xl font-heading font-bold">
        {exercise.name}
        {exercise.ownerId && <CustomBadge />}
      </h1>

      {exercise.ownerId === userId && <CustomExerciseActions exerciseId={exercise.id} name={exercise.name} />}

      <div className="mt-2 flex flex-wrap gap-2 text-sm">
        <span className="flex items-center gap-1 rounded-full bg-surface border border-border px-3 py-1 capitalize">
          <Target className="h-4 w-4" /> {exercise.target}
        </span>
        <span className="flex items-center gap-1 rounded-full bg-surface border border-border px-3 py-1 capitalize">
          <Dumbbell className="h-4 w-4" /> {exercise.equipment}
        </span>
        <span className="rounded-full bg-surface border border-border px-3 py-1 capitalize">
          {exercise.bodyPart}
        </span>
      </div>

      {secondaryMuscles.length > 0 && (
        <p className="mt-3 text-sm text-muted">
          Muscles secondaires : {secondaryMuscles.join(", ")}
        </p>
      )}

      {steps.length > 0 && (
        <div className="mt-5">
          <h2 className="font-medium">Instructions</h2>
          <ol className="mt-2 space-y-2">
            {steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground text-xs font-semibold">
                  {i + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      <div className="mt-6">
        <AddToTemplateButton exerciseId={exercise.id} template={firstTemplate} />
      </div>

      <p className="mt-6 text-xs text-muted">{exercise.attribution}</p>
    </div>
  );
}
