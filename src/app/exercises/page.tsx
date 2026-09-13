import { prisma } from "@/lib/db";
import { ExerciseCard } from "@/components/exercises/ExerciseCard";
import { FilterBar } from "@/components/exercises/FilterBar";
import type { Prisma } from "@/generated/prisma";

export default async function ExercisesPage({
  searchParams,
}: PageProps<"/exercises">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const category = typeof sp.category === "string" ? sp.category : undefined;
  const equipment = typeof sp.equipment === "string" ? sp.equipment : undefined;
  const target = typeof sp.target === "string" ? sp.target : undefined;

  const where: Prisma.ExerciseWhereInput = {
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
      },
    }),
    prisma.exercise.findMany({
      distinct: ["category"],
      select: { category: true },
      orderBy: { category: "asc" },
    }),
    prisma.exercise.findMany({
      distinct: ["equipment"],
      select: { equipment: true },
      orderBy: { equipment: "asc" },
    }),
    prisma.exercise.findMany({
      distinct: ["target"],
      select: { target: true },
      orderBy: { target: "asc" },
    }),
  ]);

  return (
    <div className="mx-auto max-w-lg px-4">
      <h1 className="pt-4 text-xl font-heading font-bold">Bibliothèque d&apos;exercices</h1>
      <FilterBar
        categories={categories.map((c) => c.category)}
        equipments={equipments.map((e) => e.equipment)}
        targets={targets.map((t) => t.target)}
      />
      {exercises.length === 0 ? (
        <p className="py-10 text-center text-muted">Aucun exercice ne correspond.</p>
      ) : (
        <ul className="space-y-2 pb-6">
          {exercises.map((exercise) => (
            <li key={exercise.id}>
              <ExerciseCard exercise={exercise} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
