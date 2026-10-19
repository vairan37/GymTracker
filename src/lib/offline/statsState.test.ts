import { describe, expect, it } from "vitest";
import { isUsableSnapshot, isValidDataset, resolveStatsStatus } from "./statsState";
import { STATS_DATASET_VERSION } from "@/lib/stats";
import { dataset } from "@/test/statsFixtures";

const row = (userId = "u1", version: number = STATS_DATASET_VERSION) => ({
  userId,
  version,
  fetchedAt: "2026-10-19T00:00:00.000Z",
  dataset: { ...dataset({}, []), userId },
});

describe("isUsableSnapshot", () => {
  it("accepts only this user's snapshot in the current format", () => {
    expect(isUsableSnapshot(row(), "u1")).toBe(true);
    expect(isUsableSnapshot(row("u2"), "u1")).toBe(false);
    expect(isUsableSnapshot(row("u1", STATS_DATASET_VERSION + 1), "u1")).toBe(false);
    expect(isUsableSnapshot({ ...row(), dataset: { ...row().dataset, userId: "u2" } }, "u1")).toBe(false);
    expect(isUsableSnapshot(null, "u1")).toBe(false);
  });
});

describe("isValidDataset", () => {
  it("rejects another user's or another version's response", () => {
    expect(isValidDataset(dataset({}, []), "u1")).toBe(true);
    expect(isValidDataset(dataset({}, []), "u2")).toBe(false);
    expect(isValidDataset({ ...dataset({}, []), version: 0 }, "u1")).toBe(false);
    expect(isValidDataset(null, "u1")).toBe(false);
    expect(isValidDataset({ error: "unauthorized" }, "u1")).toBe(false);
  });
});

describe("resolveStatsStatus", () => {
  it("waits for IndexedDB", () => {
    expect(resolveStatsStatus(undefined, "u1", false, "idle")).toBe("loading");
  });

  it("shows a usable snapshot online or offline, even if a refresh failed", () => {
    expect(resolveStatsStatus(row(), "u1", false, "idle")).toBe("ready");
    expect(resolveStatsStatus(row(), "u1", true, "error")).toBe("ready");
  });

  it("asks to connect once when offline with nothing usable", () => {
    expect(resolveStatsStatus(null, "u1", false, "idle")).toBe("offline-empty");
    // A snapshot of another account or an old format counts as nothing.
    expect(resolveStatsStatus(row("u2"), "u1", false, "idle")).toBe("offline-empty");
    expect(resolveStatsStatus(row("u1", 0), "u1", false, "loading")).toBe("offline-empty");
  });

  it("downloads, or reports the failure, when online with nothing usable", () => {
    expect(resolveStatsStatus(null, "u1", true, "loading")).toBe("loading");
    expect(resolveStatsStatus(null, "u1", true, "error")).toBe("error");
  });
});
