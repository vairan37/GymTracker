import Link from "next/link";
import { ArrowRight } from "lucide-react";
import clsx from "clsx";
import { DeskCard } from "@/components/desktop/DeskCard";
import { StartWorkoutButton } from "@/components/workouts/StartWorkoutButton";

export type TemplateTile = { id: string; name: string; muscles: string[]; exercises: number; lastDone: string };

/** The templates as tiles; the first one (the next session) ringed, with « Démarrer ». */
export function TemplateTiles({ tiles }: { tiles: TemplateTile[] }) {
  return (
    <DeskCard
      title="Séances types"
      aside={
        <Link href="/workouts" className="inline-flex items-center gap-1 font-semibold text-accent">
          Gérer <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      }
    >
      {tiles.length === 0 ? (
        <div className="mt-6 flex flex-col items-center gap-2 py-6 text-sm text-muted">
          Aucune séance type
          <Link href="/workouts/new" className="font-semibold text-accent">
            Créer une séance
          </Link>
        </div>
      ) : (
        <div className="mt-3.5 grid grid-cols-2 gap-3">
          {tiles.map((t, i) => (
            <div
              key={t.id}
              className={clsx("flex min-w-0 flex-col gap-1 rounded-[14px] bg-surface p-3.5", i === 0 && "ring-2 ring-accent")}
            >
              <span className="truncate font-heading text-[15px] font-bold">{t.name}</span>
              <span className="truncate text-xs text-muted">{t.muscles.length ? t.muscles.join(" · ") : "—"}</span>
              <span className="truncate text-[11px] text-muted">
                {t.exercises} exo{t.exercises !== 1 ? "s" : ""} · {t.lastDone}
              </span>
              {i === 0 ? (
                <StartWorkoutButton
                  workoutId={t.id}
                  isTemplate
                  label="Démarrer"
                  className="mt-2 w-full bg-accent! text-center text-sm text-accent-foreground!"
                />
              ) : (
                <Link
                  href={`/workouts/${t.id}`}
                  className="mt-2 rounded-pill border border-border py-1.5 text-center text-sm font-semibold text-foreground"
                >
                  Modifier
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </DeskCard>
  );
}
