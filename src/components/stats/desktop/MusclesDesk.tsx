"use client";

import { useMemo } from "react";
import { DeskCard } from "@/components/desktop/DeskCard";
import { SetsHeatmap } from "@/components/desktop/SetsHeatmap";
import { setsByMuscle, setsByZoneComparison, weeklySetsByMuscle, type MuscleSlug } from "@/lib/stats";
import { useStatsView } from "../StatsDataProvider";
import { EmptyState } from "../EmptyState";
import { MuscleRanking, ZonesRadar } from "../muscles/MusclesOverview";
import { MuscleDetail } from "../muscles/MuscleDetail";

const WEEKS = 12;

/** Desktop Muscles: 12-week heatmap, then the zones radar and ranking, or the selected muscle's sheet. */
export function MusclesDesk({ selected }: { selected?: MuscleSlug }) {
  const { rows, allRows, range, previous, today, dataset } = useStatsView();
  const { heatmap, zones, ranking } = useMemo(
    () => ({
      heatmap: weeklySetsByMuscle(allRows, today, WEEKS),
      zones: setsByZoneComparison(allRows, range, previous),
      ranking: setsByMuscle(rows).sort((a, b) => b.sets - a.sets),
    }),
    [allRows, rows, range, previous, today]
  );

  if (dataset.sets.length === 0) return <EmptyState />;

  return (
    <div className="flex flex-col gap-4">
      <DeskCard title="Séries par muscle et par semaine" aside="clique un muscle pour sa fiche">
        <SetsHeatmap
          weeks={heatmap.weeks}
          rows={heatmap.muscles.map((m) => ({ key: m.slug, label: m.label, sets: m.sets, href: `/stats/muscles/${m.slug}` }))}
          selectedKey={selected}
          labelWidth={96}
        />
      </DeskCard>
      {selected ? (
        <DeskCard>
          <MuscleDetail muscle={selected} embedded />
        </DeskCard>
      ) : rows.length === 0 ? (
        <EmptyState message="Aucune série sur cette période" detail="Choisis une période plus longue pour voir tes muscles." />
      ) : (
        <div className="grid grid-cols-2 items-start gap-4">
          <DeskCard title="Répartition par zone" aside={previous ? "vs période d'avant" : undefined}>
            <div className="mt-2">
              <ZonesRadar zones={zones} compare={previous != null} />
            </div>
          </DeskCard>
          <DeskCard title="Classement" aside="séries sur la période">
            <div className="mt-2">
              <MuscleRanking ranking={ranking} />
            </div>
          </DeskCard>
        </div>
      )}
    </div>
  );
}
