"use client";

import { CloudOff, TriangleAlert } from "lucide-react";
import { useStatsData } from "./StatsDataProvider";
import { EmptyState } from "./EmptyState";

/** Renders the stats pages once the device holds the data, and a clear state otherwise. */
export function StatsGate({ children }: { children: React.ReactNode }) {
  const { status, refresh } = useStatsData();

  if (status === "ready") return <>{children}</>;
  if (status === "offline-empty") {
    return (
      <div className="mt-6">
        <EmptyState
          icon={CloudOff}
          message="Connecte-toi une fois pour télécharger tes données"
          detail="Elles resteront ensuite consultables hors ligne."
        />
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="mt-6">
        <EmptyState
          icon={TriangleAlert}
          message="Impossible de charger tes stats"
          action={
            <button
              type="button"
              onClick={refresh}
              className="mt-2 rounded-pill border border-border px-4 py-1.5 text-sm font-medium text-foreground"
            >
              Réessayer
            </button>
          }
        />
      </div>
    );
  }
  return <StatsSkeleton />;
}

export function StatsSkeleton() {
  return (
    <div className="mt-4 space-y-3" aria-busy="true" aria-label="Chargement des stats">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-28 animate-pulse rounded-lg bg-surface" />
      ))}
    </div>
  );
}
