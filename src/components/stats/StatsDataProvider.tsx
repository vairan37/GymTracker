"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { localDb } from "@/lib/offline/db";
import { downloadStatsSnapshot, dropOtherStatsSnapshots, snapshotDownload } from "@/lib/offline/statsSnapshot";
import { resolveStatsStatus, type FetchState, type StatsStatus } from "@/lib/offline/statsState";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import {
  bucketUnitFor,
  filterRows,
  firstDayOf,
  timeBuckets,
  type Bucket,
  type BucketUnit,
  mergeLocalSets,
  periodRange,
  previousRange,
  toStatRows,
  type DateRange,
  type PeriodKey,
  type StatRow,
  type StatsDataset,
} from "@/lib/stats";
import { usePeriod } from "./usePeriod";

/** Re-download on tab focus only when the snapshot is older than this. */
const REFRESH_AFTER_MS = 60_000;

type StatsData = {
  status: StatsStatus;
  /** Snapshot with the device's recent edits laid over it; null until one is stored. */
  dataset: StatsDataset | null;
  /** Every set of the user, oldest first. */
  rows: StatRow[];
  /** When the device last downloaded the snapshot. */
  fetchedAt: Date | null;
  refreshing: boolean;
  online: boolean;
  refresh: () => void;
  /** Fixed for the page's lifetime, so every chart reads the same "today". */
  today: Date;
};

const StatsDataContext = createContext<StatsData | null>(null);

/**
 * Serves the stats of `userId` from IndexedDB, so they work offline, and
 * keeps the snapshot fresh: downloaded on open, when the network comes back
 * and when the tab regains focus. `userId` comes from the server session —
 * a snapshot of any other account is never read and is deleted.
 */
export function StatsDataProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const online = useOnlineStatus();
  const [today] = useState(() => new Date());
  const fetchState = useSyncExternalStore(
    snapshotDownload.subscribe,
    () => snapshotDownload.state(userId),
    (): FetchState => "idle"
  );

  // undefined while reading, null when nothing is stored.
  const row = useLiveQuery(async () => (await localDb.statsSnapshots.get(userId)) ?? null, [userId]);
  const generatedAt = row?.dataset.generatedAt ?? "";
  const localSets = useLiveQuery(
    () =>
      localDb.setLogs
        .filter((l) => l.deleted === true || l.syncedAt === null || l.syncedAt > generatedAt)
        .toArray(),
    [generatedAt],
    []
  );

  const refresh = useCallback(() => {
    if (navigator.onLine) void downloadStatsSnapshot(userId);
  }, [userId]);

  useEffect(() => {
    void dropOtherStatsSnapshots(userId);
  }, [userId]);

  // On open and whenever the network comes back.
  useEffect(() => {
    if (online) refresh();
  }, [online, refresh]);

  const fetchedAt = row?.fetchedAt ?? null;
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (!fetchedAt || Date.now() - new Date(fetchedAt).getTime() > REFRESH_AFTER_MS) refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [fetchedAt, refresh]);

  const status = resolveStatsStatus(row, userId, online, fetchState);
  const dataset = useMemo(
    () => (status === "ready" && row ? mergeLocalSets(row.dataset, localSets) : null),
    [status, row, localSets]
  );
  const rows = useMemo(() => (dataset ? toStatRows(dataset) : []), [dataset]);

  const value = useMemo<StatsData>(
    () => ({
      status,
      dataset,
      rows,
      fetchedAt: fetchedAt ? new Date(fetchedAt) : null,
      refreshing: fetchState === "loading",
      online,
      refresh,
      today,
    }),
    [status, dataset, rows, fetchedAt, fetchState, online, refresh, today]
  );

  return <StatsDataContext.Provider value={value}>{children}</StatsDataContext.Provider>;
}

export function useStatsData(): StatsData {
  const ctx = useContext(StatsDataContext);
  if (!ctx) throw new Error("useStatsData must be used inside <StatsDataProvider>");
  return ctx;
}

export type StatsView = {
  dataset: StatsDataset;
  /** Every set, all time. */
  allRows: StatRow[];
  /** Sets of the selected period. */
  rows: StatRow[];
  period: PeriodKey;
  range: DateRange;
  /** The same-length range before; null for "tout". */
  previous: DateRange | null;
  /** Chart buckets covering the period (an open "tout" starts at the first session). */
  buckets: Bucket[];
  bucketUnit: BucketUnit;
  /** First session day, all time. */
  firstDay: Date | null;
  today: Date;
};

/** The data of the selected period. Only valid under <StatsGate>, once the status is "ready". */
export function useStatsView(): StatsView {
  const { dataset, rows: allRows, today } = useStatsData();
  const period = usePeriod();
  return useMemo(() => {
    if (!dataset) throw new Error("useStatsView needs a ready snapshot (render it under <StatsGate>)");
    const range = periodRange(period, today);
    const firstDay = firstDayOf(allRows);
    const bucketUnit = bucketUnitFor(range, firstDay);
    return {
      dataset,
      allRows,
      rows: filterRows(allRows, range),
      period,
      range,
      previous: previousRange(period, today),
      buckets: timeBuckets(range, bucketUnit, firstDay),
      bucketUnit,
      firstDay,
      today,
    };
  }, [dataset, allRows, period, today]);
}
