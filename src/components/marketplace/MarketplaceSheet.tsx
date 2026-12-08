import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import type { MarketplaceDetail } from "@/lib/server/marketplace";
import { AddButton } from "./AddButton";
import { ReportButton } from "./ReportButton";
import { addsLabel, groupLine } from "./labels";

/** A published exercise's sheet: shared by the phone page and the desktop side column. */
export function MarketplaceSheet({
  detail,
  imageClassName,
  action,
}: {
  detail: MarketplaceDetail;
  imageClassName?: string;
  /** Replaces « Ajouter à ma bibliothèque » (the pickers add to the workout instead). */
  action?: React.ReactNode;
}) {
  const steps = detail.instructions
    .split("\n") // one step per line, as toExerciseColumns does
    .map((s) => s.trim())
    .filter(Boolean);
  return (
    <div>
      <ExerciseImage
        src={detail.image}
        alt={detail.name}
        size={360}
        className={imageClassName ?? "mx-auto aspect-square w-full max-w-80 rounded-2xl object-cover"}
      />
      <h2 className="mt-4 text-xl font-heading font-bold">{detail.name}</h2>
      <p className="mt-1 text-sm text-muted">{groupLine(detail.muscleGroup, detail.equipment)}</p>
      <p className="text-sm text-muted">
        par {detail.author} · {addsLabel(detail.adds)}
        {detail.hidden && " · Masqué"}
      </p>

      {!detail.mine && (
        <div className="mt-4">
          {action ?? <AddButton exerciseId={detail.exerciseId} name={detail.name} added={detail.added} variant="full" />}
        </div>
      )}

      {steps.length > 0 && (
        <div className="mt-5">
          <h3 className="font-medium">Instructions</h3>
          <ol className="mt-2 space-y-2">
            {steps.map((step, i) => (
              <li key={i} className="flex gap-3 text-sm">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent-100 text-xs font-semibold text-accent">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {!detail.mine && (
        <div className="mt-6">
          <ReportButton exerciseId={detail.exerciseId} />
        </div>
      )}
    </div>
  );
}
