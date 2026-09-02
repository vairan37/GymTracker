import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Target, Dumbbell } from "lucide-react";
import { prisma } from "@/lib/db";

export default async function ExerciseDetailPage({
  params,
}: PageProps<"/exercises/[id]">) {
  const { id } = await params;
  const exercise = await prisma.exercise.findUnique({ where: { id } });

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
        <Image
          src={exercise.gifUrl}
          alt={exercise.name}
          width={360}
          height={360}
          unoptimized
          className="mx-auto h-72 w-72 object-contain"
        />
      </div>

      <h1 className="mt-4 text-xl font-semibold">{exercise.name}</h1>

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

      <p className="mt-6 text-xs text-muted">{exercise.attribution}</p>
    </div>
  );
}
