import { STATS_DATASET_VERSION, type StatsDataset } from "@/lib/stats";
import type { StatsSnapshotRow } from "./db";

/**
 * What the stats pages can show, from the stored snapshot and the network:
 * - loading: reading IndexedDB, or downloading a first snapshot;
 * - ready: a snapshot of this user, in the current format;
 * - offline-empty: no usable snapshot and no network to get one;
 * - error: no usable snapshot and the download failed.
 */
export type StatsStatus = "loading" | "ready" | "offline-empty" | "error";

export type FetchState = "idle" | "loading" | "error";

/** A stored row is only usable for its own user and in the current format. */
export function isUsableSnapshot(row: StatsSnapshotRow | null | undefined, userId: string): row is StatsSnapshotRow {
  return row != null && row.userId === userId && row.version === STATS_DATASET_VERSION && row.dataset.userId === userId;
}

/** Whether a server response can be stored as this user's snapshot. */
export function isValidDataset(value: unknown, userId: string): value is StatsDataset {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Partial<StatsDataset>;
  return v.version === STATS_DATASET_VERSION && v.userId === userId && Array.isArray(v.sets);
}

/** `row` is undefined while IndexedDB is still being read, null when nothing is stored. */
export function resolveStatsStatus(
  row: StatsSnapshotRow | null | undefined,
  userId: string,
  online: boolean,
  fetchState: FetchState
): StatsStatus {
  if (row === undefined) return "loading";
  if (isUsableSnapshot(row, userId)) return "ready";
  if (!online) return "offline-empty";
  if (fetchState === "error") return "error";
  return "loading";
}
