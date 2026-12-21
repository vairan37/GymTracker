"use client";

import clsx from "clsx";
import { DeskCard } from "@/components/desktop/DeskCard";
import type { MuscleZone } from "@/lib/stats";
import { useUrlParams } from "../useUrlParams";

const ITEM =
  "flex w-full items-center justify-between rounded-[10px] px-2.5 py-1.5 text-left text-[13px]";
const ON = "bg-accent-100 font-semibold text-accent-700";

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-4 first:mt-1">
      <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
        {title}
      </h3>
      {children}
    </div>
  );
}

/** Zone, equipment and source filters, always visible; each one lives in the URL. */
export function LibraryFilters({
  total,
  zones,
  zone,
  equipments,
  equipment,
  mine,
  mineCount,
}: {
  total: number;
  zones: { key: MuscleZone; label: string; count: number }[];
  zone: MuscleZone | null;
  equipments: string[];
  equipment: string;
  mine: boolean;
  mineCount: number;
}) {
  const { set, searchParams, pathname, router } = useUrlParams();
  const active = ["zone", "equipment", "source", "category", "target"].some(
    (k) => searchParams.get(k),
  );

  const reset = () => {
    const q = searchParams.get("q");
    router.replace(q ? `${pathname}?q=${encodeURIComponent(q)}` : pathname);
  };
  const pill = (on: boolean) =>
    clsx(
      "rounded-pill px-2.5 py-1 text-[11px] font-semibold",
      on ? "bg-accent text-accent-foreground" : "bg-surface text-muted",
    );

  return (
    <>
      {/* Below xl a third column leaves the list no room: the filters become one bar above the list and the sheet. */}
      <DeskCard className="col-span-2 xl:hidden">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={zone == null}
            onClick={() => set("zone", "")}
            className={pill(zone == null)}
          >
            Toutes · {total}
          </button>
          {zones.map((z) => (
            <button
              key={z.key}
              type="button"
              aria-pressed={zone === z.key}
              onClick={() => set("zone", zone === z.key ? "" : z.key)}
              className={pill(zone === z.key)}
            >
              {z.label} · {z.count}
            </button>
          ))}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <select
            value={equipment}
            onChange={(e) => set("equipment", e.target.value)}
            aria-label="Équipement"
            className="rounded-[10px] bg-surface px-2.5 py-1.5 text-xs capitalize"
          >
            <option value="">Tout l&apos;équipement</option>
            {equipments.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-pressed={!mine}
            onClick={() => set("source", "")}
            className={pill(!mine)}
          >
            Tous
          </button>
          <button
            type="button"
            aria-pressed={mine}
            onClick={() => set("source", "mine")}
            className={pill(mine)}
          >
            Mes exercices · {mineCount}
          </button>
          {active && (
            <button
              type="button"
              onClick={reset}
              className="ml-auto text-xs font-semibold text-muted"
            >
              Réinitialiser
            </button>
          )}
        </div>
      </DeskCard>
      <DeskCard className="sticky top-4 hidden max-h-[calc(100dvh-2rem)] overflow-y-auto xl:block">
        <Section title="Zone">
          <button
            type="button"
            aria-pressed={zone == null}
            onClick={() => set("zone", "")}
            className={clsx(ITEM, zone == null && ON)}
          >
            Toutes{" "}
            <span className="text-[11px] tabular-nums text-muted">{total}</span>
          </button>
          {zones.map((z) => (
            <button
              key={z.key}
              type="button"
              aria-pressed={zone === z.key}
              onClick={() => set("zone", zone === z.key ? "" : z.key)}
              className={clsx(ITEM, zone === z.key && ON)}
            >
              {z.label}{" "}
              <span className="text-[11px] tabular-nums text-muted">
                {z.count}
              </span>
            </button>
          ))}
        </Section>
        <Section title="Équipement">
          <div className="flex flex-wrap gap-1.5">
            {equipments.map((e) => (
              <button
                key={e}
                type="button"
                aria-pressed={equipment === e}
                onClick={() => set("equipment", equipment === e ? "" : e)}
                className={clsx(pill(equipment === e), "capitalize")}
              >
                {e}
              </button>
            ))}
          </div>
        </Section>
        <Section title="Source">
          <button
            type="button"
            aria-pressed={!mine}
            onClick={() => set("source", "")}
            className={clsx(ITEM, !mine && ON)}
          >
            Tous
          </button>
          <button
            type="button"
            aria-pressed={mine}
            onClick={() => set("source", "mine")}
            className={clsx(ITEM, mine && ON)}
          >
            Mes exercices{" "}
            <span className="text-[11px] tabular-nums text-muted">
              {mineCount}
            </span>
          </button>
        </Section>
        {active && (
          <button
            type="button"
            onClick={reset}
            className="mt-4 w-full rounded-[10px] bg-surface py-1.5 text-xs font-semibold text-muted"
          >
            Réinitialiser
          </button>
        )}
      </DeskCard>
    </>
  );
}
