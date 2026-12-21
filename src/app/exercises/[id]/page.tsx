import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Target, Dumbbell } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { visibleExercises } from "@/lib/server/customExercises";
import { publicationStatus } from "@/lib/server/marketplace";
import { PublicationLine, PublishButton } from "@/components/marketplace/usePublish";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { CustomBadge } from "@/components/exercises/CustomBadge";
import { ExerciseNoteSection } from "@/components/exercises/ExerciseNote";
import { CustomExerciseActions } from "@/components/exercises/CustomExerciseActions";
import { LibraryDesk } from "@/components/exercises/desktop/LibraryDesk";
import { loadExerciseLibrary } from "@/lib/server/exerciseLibrary";
import { isPhoneUserAgent } from "@/lib/server/device";
import { headers } from "next/headers";
import { secondaryMusclesOf, stringListOf } from "@/lib/templates";

export default async function ExerciseDetailPage({
  params,
  searchParams,
}: PageProps<"/exercises/[id]">) {
  const { id } = await params;
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const exercise = await prisma.exercise.findFirst({
    where: { id, ...visibleExercises(userId) },
  });

  if (!exercise) notFound();

  const publication = exercise.ownerId === userId ? await publicationStatus(prisma, userId, exercise.id) : null;
  const secondaryMuscles = secondaryMusclesOf(exercise.secondaryMuscles);
  const steps = stringListOf(exercise.instructionStepsFr);
  // A phone never shows the desktop library: skip its catalogue and set-log scan.
  const library = isPhoneUserAgent((await headers()).get("user-agent"))
    ? null
    : await loadExerciseLibrary(userId, await searchParams, id);

  return (
    <>
      <div className="lg:hidden">
        <div className="mx-auto max-w-lg px-4 lg:max-w-2xl pb-8">
          <div className="flex items-center justify-between gap-3 pt-4">
            <Link
              href="/exercises"
              className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted"
            >
              <ArrowLeft className="h-4 w-4" /> Retour
            </Link>
            {publication && <CustomExerciseActions exerciseId={exercise.id} name={exercise.name} />}
          </div>

          <ExerciseImage
            src={exercise.gifUrl}
            alt={exercise.name}
            size={360}
            className="mx-auto mt-3 aspect-square w-full max-w-80 rounded-2xl object-cover"
          />

          <h1 className="mt-4 flex items-center gap-2 text-xl font-heading font-bold">
            {exercise.name}
            {exercise.ownerId && <CustomBadge market={publication?.isCopy} />}
          </h1>

          {publication && <PublicationLine exerciseId={exercise.id} status={publication} />}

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

          <ExerciseNoteSection exerciseId={exercise.id} className="mt-4" />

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

          {publication && !publication.isCopy && (
            <div className="mt-6">
              <PublishButton exerciseId={exercise.id} status={publication} />
            </div>
          )}

          <p className="mt-6 text-xs text-muted">{exercise.attribution}</p>
        </div>
      </div>
      <div className="hidden lg:block">
        {library && <LibraryDesk data={library} />}
      </div>
    </>
  );
}
