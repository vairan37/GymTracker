import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SyncResponse } from "@/lib/sync/protocol";
import { localDb } from "./db";
import { applyResponse, clearLocalData, syncNow, syncStatus } from "./sync";
import { startSessionFrom } from "./writes";
import { wipeAccount } from "./wipeAccount";

const template = { id: "t1", name: "Push", date: null, isTemplate: true, sortOrder: 0, sourceId: null, createdAt: "2026-11-01T10:00:00.000Z", updatedAt: null };
const answer = (userId: string): SyncResponse => ({
  userId, acked: [], cursor: "2026-12-01T10:00:00.000Z", full: true, workouts: [template], workoutExercises: [], setLogs: [], exercises: [], exerciseNotes: [], tombstones: [],
  prefs: { email: "a@b.c", units: "kg", weeklyGoal: 4, bodyWeightKg: null, weightStepKg: 1.5, restSeconds: 90 },
});
const everything = async () => Object.fromEntries(await Promise.all(localDb.tables.map(async (t) => [t.name, await t.toArray()] as const)));
const rows = async () => (await Promise.all(localDb.tables.map((t) => t.count()))).reduce((a, b) => a + b, 0);

let dropped: string[];
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  dropped = [];
  vi.stubGlobal("caches", { keys: async () => ["pages", "gymtracker-exercises-api", "gymtracker-media"], delete: async (n: string) => void dropped.push(n) });
  await localDb.open();
  await applyResponse(answer("u1"), []);
  await startSessionFrom("t1");
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await localDb.delete();
});

/** The server refusing the session (401), then answering `reply` when asked about the account. */
function refused(reply: () => Promise<Response>) {
  const asked: unknown[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    if (url !== "/api/account/deleted") return new Response("unauthorized", { status: 401 });
    asked.push(JSON.parse(init.body as string));
    return reply();
  }));
  return asked;
}

describe("a refused session", () => {
  it.each([
    ["the session has only expired", async () => Response.json({ deleted: [] })],
    ["another account was deleted", async () => Response.json({ deleted: ["u2"] })],
    ["the network drops", async () => Promise.reject(new TypeError("Failed to fetch"))],
    ["the server fails", async () => Response.json({ deleted: ["u1"] }, { status: 500 })],
    ["the answer is a page", async () => new Response("<html>")],
    ["the answer is empty", async () => Response.json(null)],
    ["the answer isn't a list", async () => Response.json({ deleted: "u1" })],
  ])("erases nothing when %s", async (_, reply) => {
    const before = await everything();
    const asked = refused(reply);
    await syncNow();
    expect(asked).toEqual([{ ids: ["u1"] }]);
    expect(await everything()).toEqual(before);
    expect(syncStatus.get().state).toBe("unauthorized");
  });

  it("erases everything, unsent edits included, once the server says the account was deleted", async () => {
    refused(async () => Response.json({ deleted: ["u1"] }));
    await syncNow();
    expect(await rows()).toBe(0);
    expect(syncStatus.get().state).toBe("account-deleted");
    expect(dropped).toEqual(["pages", "gymtracker-exercises-api"]);
    // Nothing left to ask about.
    const asked = refused(async () => Response.json({ deleted: ["u1"] }));
    await syncNow();
    expect(asked).toEqual([]);
  });

  it("asks nothing while offline or on another error", async () => {
    const before = await everything();
    for (const status of [403, 500, 503]) {
      const fetched = vi.fn(async () => Response.json({}, { status }));
      vi.stubGlobal("fetch", fetched);
      await syncNow();
      expect(fetched).toHaveBeenCalledTimes(1);
    }
    expect(await everything()).toEqual(before);
  });
});

describe("two accounts on one device", () => {
  it("keeps what the other one left waiting", async () => {
    await clearLocalData("u2");
    await applyResponse(answer("u2"), []);
    await startSessionFrom("t1");
    const waiting = await localDb.outbox.where("userId").equals("u1").toArray();
    expect(waiting.length).toBeGreaterThan(0);
    expect(await wipeAccount("u2")).toBe(true);
    expect(await localDb.outbox.toArray()).toEqual(waiting);
    expect(await localDb.workouts.count()).toBe(0);
  });

  it("drops a deleted neighbour's edits without touching the account in use", async () => {
    await clearLocalData("u2");
    await applyResponse(answer("u2"), []);
    expect(await wipeAccount("u1")).toBe(false);
    expect(await localDb.outbox.where("userId").equals("u1").count()).toBe(0);
    expect(await localDb.workouts.count()).toBe(1);
    expect(dropped).toEqual([]);
  });
});
