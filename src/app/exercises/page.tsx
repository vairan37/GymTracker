import Link from "next/link";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { visibleExercises } from "@/lib/server/customExercises";
import { ExerciseCard } from "@/components/exercises/ExerciseCard";
import { FilterBar } from "@/components/exercises/FilterBar";
import type { Prisma } from "@/generated/prisma";
import { LibraryDesk } from "@/components/exercises/desktop/LibraryDesk";
import { loadExerciseLibrary } from "@/lib/server/exerciseLibrary";
import { isPhoneUserAgent } from "@/lib/server/device";
import { headers } from "next/headers";
import { originOf, originSelect } from "@/lib/exerciseOrigin";

export default async function ExercisesPage({
  searchParams,
}: PageProps<"/exercises">) {
  const sp = await searchParams;
  const userId = await requireUserId();
  const visible = visibleExercises(userId);
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const category = typeof sp.category === "string" ? sp.category : undefined;
  const equipment = typeof sp.equipment === "string" ? sp.equipment : undefined;
  const target = typeof sp.target === "string" ? sp.target : undefined;

  const where: Prisma.ExerciseWhereInput = {
    AND: [visible],
    ...(q ? { name: { contains: q } } : {}),
    ...(category ? { category } : {}),
    ...(equipment ? { equipment } : {}),
    ...(target ? { target } : {}),
  };

  const [exercises, categories, equipments, targets] = await Promise.all([
    prisma.exercise.findMany({
      where,
      orderBy: { name: "asc" },
      take: 100,
      select: {
        id: true,
        name: true,
        category: true,
        bodyPart: true,
        equipment: true,
        target: true,
        image: true,
        ...originSelect,
      },
    }),
    prisma.exercise.findMany({
      where: visible,
      distinct: ["category"],
      select: { category: true },
      orderBy: { category: "asc" },
    }),
    prisma.exercise.findMany({
      where: visible,
      distinct: ["equipment"],
      select: { equipment: true },
      orderBy: { equipment: "asc" },
    }),
    prisma.exercise.findMany({
      where: visible,
      distinct: ["target"],
      select: { target: true },
      orderBy: { target: "asc" },
    }),
  ]);
  // A phone never shows the desktop library: skip its catalogue and set-log scan.
  const library = isPhoneUserAgent((await headers()).get("user-agent"))
    ? null
    : await loadExerciseLibrary(userId, sp);

  return (
    <>
      <div className="lg:hidden">
        <div className="mx-auto max-w-lg px-4">
          <div className="flex items-center justify-between gap-3 pt-4">
            <h1 className="text-xl font-heading font-bold">
              Bibliothèque d&apos;exercices
            </h1>
            <Link
              href="/exercises/new"
              className="flex shrink-0 items-center gap-1 rounded-full bg-accent px-3 py-1.5 text-sm font-semibold text-accent-foreground active:scale-[0.97] transition-transform"
            >
              <Plus className="h-4 w-4" /> Créer
            </Link>
          </div>
          <FilterBar
            categories={categories.map((c) => c.category)}
            equipments={equipments.map((e) => e.equipment)}
            targets={targets.map((t) => t.target)}
          />
          {exercises.length === 0 ? (
            <p className="py-10 text-center text-muted">
              Aucun exercice ne correspond.
            </p>
          ) : (
            <ul className="space-y-2 pb-6">
              {exercises.map((exercise) => (
                <li key={exercise.id}>
                  <ExerciseCard
                    exercise={{
                      ...exercise,
                      ...originOf(exercise),
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <div className="hidden lg:block">
        {library && <LibraryDesk data={library} userId={userId} />}
      </div>
    </>
  );
}
