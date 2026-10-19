"use client";

import { useEffect, useState } from "react";
import { RefreshCw, WifiOff } from "lucide-react";
import clsx from "clsx";
import { useStatsData } from "./StatsDataProvider";
import { formatDateTime, formatRelative } from "./format";

/** Discreet line saying how fresh the stats snapshot is. */
export function SyncStatus({ className }: { className?: string }) {
  const { fetchedAt, refreshing, online } = useStatsData();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  if (!fetchedAt) return null;
  return (
    <p className={clsx("flex items-center gap-1.5 text-[11px] text-muted", className)} aria-live="polite">
      {online ? (
        <RefreshCw aria-hidden className={clsx("h-3 w-3", refreshing && "animate-spin")} />
      ) : (
        <WifiOff aria-hidden className="h-3 w-3" />
      )}
      {refreshing
        ? "Synchronisation…"
        : online
          ? `Synchronisé ${formatRelative(fetchedAt, now)}`
          : `Hors ligne · données du ${formatDateTime(fetchedAt)}`}
    </p>
  );
}
