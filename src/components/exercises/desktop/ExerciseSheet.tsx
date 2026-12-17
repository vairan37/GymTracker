import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import { DeskCard } from "@/components/desktop/DeskCard";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { ExerciseNoteSection } from "@/components/exercises/ExerciseNote";
import { CustomBadge } from "@/components/exercises/CustomBadge";
import { CustomExerciseActions } from "@/components/exercises/CustomExerciseActions";
import { formatLoad } from "@/components/stats/format";
import { formatDaysAgoShort } from "@/lib/dates";
import { MUSCLE_ZONES } from "@/lib/stats";
import type { LibraryDetail } from "@/lib/server/exerciseLibrary";
import { AddToTemplateMenu } from "./AddToTemplateMenu";
import { PublicationLine, PublishButton } from "@/components/marketplace/usePublish";

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface px-2 py-2 text-center">
      <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">
        {label}
      </div>
      <div className="mt-0.5 text-sm font-semibold tabular-nums">{value}</div>
    </div>
  );
}

/** The selected exercise, on the library's right: picture, muscles, my numbers, steps, actions. */
export function ExerciseSheet({
  detail,
  templates,
  unit,
  closeHref,
}: {
  detail: LibraryDetail | null;
  templates: { id: string; name: string }[];
  unit: string;
  closeHref: string;
}) {
  if (!detail) {
    return (
      <DeskCard>
        <p className="py-10 text-center text-sm text-muted">
          Choisis un exercice
        </p>
      </DeskCard>
    );
  }
  const p = detail.practice;
  const zone = MUSCLE_ZONES.find((z) => z.key === detail.zone)?.label;

  return (
    <DeskCard className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Fiche</h2>
        {detail.explicit && (
          <Link
            href={closeHref}
            scroll={false}
            aria-label="Fermer la fiche"
            className="rounded-[8px] p-1 text-muted hover:bg-surface"
          >
            <X className="h-4 w-4" />
          </Link>
        )}
      </div>
      <ExerciseImage
        src={detail.gifUrl}
        alt={detail.name}
        size={300}
        className="mt-3 aspect-square w-full rounded-2xl bg-surface object-cover"
      />
      <div className="mt-3 flex items-start gap-2">
        <h3 className="flex min-w-0 flex-1 items-center gap-2 font-heading text-lg font-bold">
          {detail.name}
          {detail.ownerId && <CustomBadge market={detail.publication?.isCopy} />}
        </h3>
        {detail.publication && (
          <CustomExerciseActions exerciseId={detail.id} name={detail.name} />
        )}
      </div>
      {detail.publication && <PublicationLine exerciseId={detail.id} status={detail.publication} />}
      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold capitalize">
        <span className="rounded-pill bg-accent-100 px-2.5 py-1 text-accent-700">
          🎯 {detail.target}
        </span>
        <span className="rounded-pill bg-surface px-2.5 py-1 text-muted">
          {detail.equipment}
        </span>
        {zone && (
          <span className="rounded-pill bg-surface px-2.5 py-1 text-muted">
            {zone}
          </span>
        )}
      </div>
      {detail.secondaryMuscles.length > 0 && (
        <p className="mt-2 text-xs text-muted">
          Secondaires : {detail.secondaryMuscles.join(", ")}
        </p>
      )}
      <ExerciseNoteSection key={detail.id} exerciseId={detail.id} className="mt-3" />
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <Figure
          label="Record"
          value={p?.record != null ? formatLoad(p.record, unit) : "—"}
        />
        <Figure label="Séances" value={p ? String(p.sessions) : "—"} />
        <Figure
          label="Dernière"
          value={p ? formatDaysAgoShort(p.lastDay, new Date()) : "—"}
        />
      </div>
      {detail.steps.length > 0 && (
        <ol className="mt-4 space-y-2">
          {detail.steps.map((step, i) => (
            <li key={i} className="flex gap-2.5 text-[13px]">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-accent-foreground">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="mt-4">
        <AddToTemplateMenu
          exerciseId={detail.id}
          exerciseName={detail.name}
          templates={templates}
          variant="button"
        />
      </div>
      {p && (
        <Link
          href={`/stats/exercices/${detail.id}`}
          className="mt-1 flex items-center justify-center gap-1 text-sm font-semibold text-accent-700"
        >
          Voir mes stats <ArrowRight className="h-4 w-4" />
        </Link>
      )}
      {detail.publication && !detail.publication.isCopy && (
        <div className="mt-4">
          <PublishButton exerciseId={detail.id} status={detail.publication} />
        </div>
      )}
      {detail.attribution && (
        <p className="mt-4 text-[11px] text-muted">{detail.attribution}</p>
      )}
    </DeskCard>
  );
}
