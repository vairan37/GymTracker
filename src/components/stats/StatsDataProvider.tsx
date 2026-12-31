"use client";

import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { readStatsDataset } from "@/lib/offline/queries";
import { syncNow, syncStatus } from "@/lib/offline/sync";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import {
  bucketUnitFor,
  filterRows,
  firstDayOf,
  timeBuckets,
  type Bucket,
  type BucketUnit,
  periodRange,
  previousRange,
  toCardioRows,
  toStatRows,
  type CardioRow,
  type DateRange,
  type PeriodKey,
  type StatRow,
  type StatsDataset,
} from "@/lib/stats";
import { usePeriod } from "./usePeriod";

/**
 * What the stats pages can show:
 * - loading: reading IndexedDB, or the first sync is running;
 * - ready: the device holds the account's data;
 * - offline-empty: never synced and no network to do it;
 * - error: never synced and the sync failed.
 */
export type StatsStatus = "loading" | "ready" | "offline-empty" | "error";

type StatsData = {
  status: StatsStatus;
  /** The account's sessions as the stats read them; null until the first sync. */
  dataset: StatsDataset | null;
  /** Every set of the user, oldest first (reps × weight only). */
  rows: StatRow[];
  /** Every duration set (cardio, planks), oldest first. */
  cardioRows: CardioRow[];
  /** When the device last synced. */
  fetchedAt: Date | null;
  refreshing: boolean;
  online: boolean;
  refresh: () => void;
  /** Fixed for the page's lifetime, so every chart reads the same "today". */
  today: Date;
};

const StatsDataContext = createContext<StatsData | null>(null);

/**
 * Serves the stats from the synced tables in IndexedDB, so they work
 * offline and include sets not synced yet. The sync engine keeps them fresh.
 */
export function StatsDataProvider({ children }: { children: React.ReactNode }) {
  const online = useOnlineStatus();
  const [today] = useState(() => new Date());
  const sync = useSyncExternalStore(syncStatus.subscribe, syncStatus.get, syncStatus.getServer);

  // undefined while reading, null before the first sync.
  const dataset = useLiveQuery(readStatsDataset);
  const refresh = useCallback(() => void syncNow(), []);

  let status: StatsStatus = "loading";
  if (dataset) status = "ready";
  else if (dataset === null && !online) status = "offline-empty";
  else if (dataset === null && ["error", "unauthorized", "unverified"].includes(sync.state)) status = "error";

  const rows = useMemo(() => (dataset ? toStatRows(dataset) : []), [dataset]);
  const cardioRows = useMemo(() => (dataset ? toCardioRows(dataset) : []), [dataset]);
  const fetchedAt = dataset?.generatedAt ?? null;

  const value = useMemo<StatsData>(
    () => ({
      status,
      dataset: dataset ?? null,
      rows,
      cardioRows,
      fetchedAt: fetchedAt ? new Date(fetchedAt) : null,
      refreshing: sync.state === "syncing",
      online,
      refresh,
      today,
    }),
    [status, dataset, rows, cardioRows, fetchedAt, sync.state, online, refresh, today]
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
  /** Duration sets, all time, then of the selected period. */
  allCardioRows: CardioRow[];
  cardioRows: CardioRow[];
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
  const { dataset, rows: allRows, cardioRows: allCardioRows, today } = useStatsData();
  const period = usePeriod();
  return useMemo(() => {
    if (!dataset) throw new Error("useStatsView needs ready data (render it under <StatsGate>)");
    const range = periodRange(period, today);
    // A cardio session counts as a session: it can be the first one.
    const firstDay = firstDayOf([...allRows, ...allCardioRows]);
    const bucketUnit = bucketUnitFor(range, firstDay);
    return {
      dataset,
      allRows,
      rows: filterRows(allRows, range),
      allCardioRows,
      cardioRows: filterRows(allCardioRows, range),
      period,
      range,
      previous: previousRange(period, today),
      buckets: timeBuckets(range, bucketUnit, firstDay),
      bucketUnit,
      firstDay,
      today,
    };
  }, [dataset, allRows, allCardioRows, period, today]);
}
