import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/session";
import { DeleteWorkoutButton } from "@/components/workouts/DeleteWorkoutButton";
import { StartWorkoutButton } from "@/components/workouts/StartWorkoutButton";
import { formatParisDate } from "@/lib/dates";

export const dynamic = "force-dynamic";

function formatDate(date: Date | null) {
  if (!date) return null;
  return formatParisDate(date, { day: "numeric", month: "short", year: "numeric" });
}

export default async function WorkoutsPage() {
  const userId = await requireUserId();
  if (!userId) redirect("/login");

  const workouts = await prisma.workout.findMany({
    where: { userId },
    orderBy: [{ isTemplate: "desc" }, { createdAt: "desc" }],
    include: { _count: { select: { exercises: true } } },
  });

  const templates = workouts.filter((w) => w.isTemplate);
  const sessions = workouts.filter((w) => !w.isTemplate);

  return (
    <div className="mx-auto max-w-lg px-4 pb-8">
      <div className="flex items-center justify-between pt-4">
        <h1 className="text-xl font-heading font-bold">Séances</h1>
        <Link
          href="/workouts/new"
          className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-foreground"
        >
          + Nouvelle
        </Link>
      </div>

      <section className="mt-5">
        <h2 className="text-sm font-medium text-muted">Templates</h2>
        {templates.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            Aucun template. Crée-en un pour réutiliser une séance type (ex:
            &quot;Push A&quot;, &quot;Leg day&quot;).
          </p>
        ) : (
          <ul className="mt-2 space-y-2">
            {templates.map((w) => (
              <li
                key={w.id}
                className="flex items-center gap-2 rounded-xl border border-border bg-surface p-3"
              >
                <Link href={`/workouts/${w.id}`} className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{w.name}</span>
                  <span className="text-sm text-muted">
                    {w._count.exercises} exercice(s)
                  </span>
                </Link>
                <StartWorkoutButton workoutId={w.id} isTemplate label="Démarrer" />
                <DeleteWorkoutButton workoutId={w.id} name={w.name} isTemplate />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-5">
        <h2 className="text-sm font-medium text-muted">Séances</h2>
        {sessions.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Aucune séance pour l&apos;instant.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {sessions.map((w) => (
              <li
                key={w.id}
                className="flex items-center gap-2 rounded-xl border border-border bg-surface p-3"
              >
                <Link href={`/workouts/${w.id}`} className="min-w-0 flex-1">
                  <p className="truncate font-medium">{w.name}</p>
                  {formatDate(w.date) && (
                    <p className="text-sm text-muted">{formatDate(w.date)}</p>
                  )}
                  <span className="text-sm text-muted">
                    {w._count.exercises} exercice(s)
                  </span>
                </Link>
                <StartWorkoutButton workoutId={w.id} isTemplate={false} label="Reprendre" />
                <DeleteWorkoutButton workoutId={w.id} name={w.name} isTemplate={false} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
