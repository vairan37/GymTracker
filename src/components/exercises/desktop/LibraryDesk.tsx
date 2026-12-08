import Link from "next/link";
import clsx from "clsx";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { DeskCard } from "@/components/desktop/DeskCard";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { CustomBadge } from "@/components/exercises/CustomBadge";
import { formatLoad } from "@/components/stats/format";
import { formatDaysAgo } from "@/lib/dates";
import { libraryHref } from "@/lib/exerciseLibrary";
import {
  OTHERS_LIMIT,
  type ExerciseLibrary,
  type LibraryItem,
} from "@/lib/server/exerciseLibrary";
import { LibraryFilters } from "./LibraryFilters";
import { LibrarySearch } from "./LibrarySearch";
import { ExerciseSheet } from "./ExerciseSheet";
import { AddToTemplateMenu } from "./AddToTemplateMenu";
import { ExerciseTabs } from "@/components/exercises/ExerciseTabs";

function Row({
  item,
  href,
  selected,
  unit,
  now,
  action,
}: {
  item: LibraryItem;
  href: string;
  selected: boolean;
  unit: string;
  now: Date;
  action?: React.ReactNode;
}) {
  return (
    <li
      className={clsx(
        "relative flex items-center gap-2.5 rounded-xl p-2 text-[13px]",
        selected ? "bg-accent-100" : "hover:bg-surface",
      )}
    >
      <ExerciseImage
        src={item.image}
        alt=""
        size={36}
        className="h-9 w-9 shrink-0 rounded-[9px] bg-surface object-cover"
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <Link
            href={href}
            scroll={false}
            aria-current={selected ? "true" : undefined}
            className="truncate font-medium after:absolute after:inset-0"
          >
            {item.name}
          </Link>
          {item.isCustom && <CustomBadge />}
        </div>
        <small className="block truncate text-[11px] text-muted">
          {item.target} · {item.equipment}
        </small>
      </div>
      {item.practice && (
        <div className="shrink-0 text-right">
          <b className="block text-[13px] font-semibold tabular-nums">
            {item.practice.record != null
              ? formatLoad(item.practice.record, unit)
              : "—"}
          </b>
          <small className="block text-[11px] text-muted">
            {formatDaysAgo(item.practice.lastDay, now)}
          </small>
        </div>
      )}
      {action && <div className="relative z-10 shrink-0">{action}</div>}
    </li>
  );
}

/** Desktop library: filters (left), the compact list (centre), the selected exercise's sheet (right). */
export function LibraryDesk({
  data,
  userId,
}: {
  data: ExerciseLibrary;
  userId: string | null;
}) {
  const now = new Date();
  const count = data.practised.length + data.othersTotal;
  const zoneLabel = data.zones.find((z) => z.key === data.zone)?.label;
  const title =
    [zoneLabel, data.equipment, data.mine ? "mes exercices" : null]
      .filter(Boolean)
      .join(" · ") || "Tous les exercices";
  const selectedId = data.selected?.explicit ? data.selected.id : null;
  const row = (item: LibraryItem) => (
    <Row
      key={item.id}
      item={item}
      href={libraryHref(item.id, data.params)}
      selected={item.id === selectedId}
      unit={data.unit}
      now={now}
      action={
        <AddToTemplateMenu
          exerciseId={item.id}
          exerciseName={item.name}
          templates={data.templates}
          variant="icon"
        />
      }
    />
  );

  return (
    <div className="flex flex-col gap-4">
      <DesktopTopBar
        title="Exercices"
        actions={
          <>
            <ExerciseTabs variant="desktop" />
            <LibrarySearch total={data.total} />
            <Link
              href="/exercises/new"
              className="whitespace-nowrap rounded-btn bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground"
            >
              + Créer
            </Link>
          </>
        }
      />
      <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-4 xl:grid-cols-[270px_minmax(0,1fr)_360px] 2xl:grid-cols-[300px_minmax(0,1fr)_420px]">
        <LibraryFilters
          total={data.total}
          zones={data.zones}
          zone={data.zone}
          equipments={data.equipments}
          equipment={data.equipment}
          mine={data.mine}
          mineCount={data.mineCount}
        />
        <DeskCard
          title={title.charAt(0).toUpperCase() + title.slice(1)}
          aside={`${count} exercice${count !== 1 ? "s" : ""}`}
        >
          {count === 0 ? (
            <p className="py-10 text-center text-sm text-muted">
              Aucun exercice ne correspond.
            </p>
          ) : (
            <>
              {data.practised.length > 0 && (
                <>
                  <h3 className="mb-1 mt-3 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Déjà pratiqués · {data.practised.length}
                  </h3>
                  <ul className="flex flex-col gap-0.5">
                    {data.practised.map(row)}
                  </ul>
                </>
              )}
              {data.othersTotal > 0 && (
                <>
                  <h3 className="mb-1 mt-4 text-[11px] font-semibold uppercase tracking-wide text-muted">
                    Autres · {data.othersTotal}
                  </h3>
                  <ul className="flex flex-col gap-0.5">
                    {data.others.map(row)}
                  </ul>
                  {data.othersTotal > OTHERS_LIMIT && (
                    <p className="mt-3 text-center text-xs text-muted">
                      + {data.othersTotal - OTHERS_LIMIT} autres, affine la
                      recherche
                    </p>
                  )}
                </>
              )}
            </>
          )}
        </DeskCard>
        <div className="sticky top-4">
          <ExerciseSheet
            detail={data.selected}
            templates={data.templates}
            unit={data.unit}
            closeHref={libraryHref(null, data.params)}
            userId={userId}
          />
        </div>
      </div>
    </div>
  );
}
