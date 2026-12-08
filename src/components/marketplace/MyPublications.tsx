import Link from "next/link";
import clsx from "clsx";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import type { MyPublication } from "@/lib/server/marketplace";
import { UnpublishButton } from "./UnpublishButton";
import { addsLabel, groupLine } from "./labels";

/** The user's published exercises: status, adds, and a way to take each one down. */
export function MyPublications({ items, grid }: { items: MyPublication[]; grid?: boolean }) {
  if (items.length === 0) return <p className="py-10 text-center text-sm text-muted">Aucun exercice publié.</p>;
  return (
    <ul className={clsx("gap-2", grid ? "grid auto-rows-fr grid-cols-1 2xl:grid-cols-2" : "flex flex-col")}>
      {items.map((item) => (
        <li key={item.exerciseId} className="flex h-full items-center gap-3 rounded-xl border border-border bg-surface p-3">
          <Link href={`/marketplace/${item.exerciseId}`} className="flex min-w-0 flex-1 items-center gap-3">
            <ExerciseImage src={item.image} alt="" size={56} className="h-14 w-14 shrink-0 rounded-lg object-cover bg-background" />
            <div className="min-w-0">
              <p className="truncate font-medium">{item.name}</p>
              <p className="truncate text-sm text-muted">{groupLine(item.muscleGroup, item.equipment)}</p>
              <p className={clsx("truncate text-xs", item.hidden ? "text-red-500" : "text-muted")}>
                {item.hidden ? "Masqué" : "Publié"} · {addsLabel(item.adds)}
              </p>
            </div>
          </Link>
          <UnpublishButton exerciseId={item.exerciseId} />
        </li>
      ))}
    </ul>
  );
}
