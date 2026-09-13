import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const exercises = await prisma.exercise.findMany({
    where: {
      workoutExercises: {
        some: { setLogs: { some: {} }, workout: { userId } },
      },
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, image: true, target: true },
  });

  return (
    <div className="mx-auto max-w-lg px-4 pb-8">
      <h1 className="pt-4 text-xl font-semibold">Historique</h1>

      {exercises.length === 0 ? (
        <p className="mt-6 text-center text-muted">
          Aucune série enregistrée pour l&apos;instant. Lance une séance pour
          commencer à suivre ta progression.
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {exercises.map((ex) => (
            <li key={ex.id}>
              <Link
                href={`/history/${ex.id}`}
                className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3"
              >
                <Image
                  src={ex.image}
                  alt=""
                  width={48}
                  height={48}
                  unoptimized
                  className="h-12 w-12 shrink-0 rounded-lg object-cover bg-background"
                />
                <div className="min-w-0">
                  <p className="truncate font-medium">{ex.name}</p>
                  <p className="truncate text-sm text-muted">{ex.target}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
