import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localDb } from "./db";
import { applyResponse, clearLocalData, pendingCount, syncNow, syncStatus, takeBatch, withSyncPaused } from "./sync";
import { SYNC_TIMEOUT_MS, isNetworkSlow, markNetworkOk } from "./network";
import { logSetGroup, startSessionFrom, deleteWorkout, updateSet, setExerciseNote, addSessionExercise, changeSessionExercise, removeSessionExercise, resetSessionToTemplate, setSessionTrackMode } from "./writes";
import { loadTemplateReset } from "./queries";
import type { OutboxEntry } from "./db";
import { opKey, type SyncOp, type SyncResponse } from "@/lib/sync/protocol";

const prefs = { email: "a@b.c", units: "kg", weeklyGoal: 4, bodyWeightKg: null, weightStepKg: 1.5, restSeconds: 90 };

function response(partial: Partial<SyncResponse> = {}): SyncResponse {
  return {
    userId: "u1",
    acked: [],
    cursor: "2026-12-01T10:00:00.000Z",
    full: false,
    workouts: [],
    workoutExercises: [],
    setLogs: [],
    exercises: [],
    exerciseNotes: [],
    tombstones: [],
    prefs,
    ...partial,
  };
}

const template = {
  id: "t1",
  name: "Push",
  date: null,
  isTemplate: true,
  sortOrder: 0,
  sourceId: null,
  createdAt: "2026-11-01T10:00:00.000Z",
  updatedAt: null,
};
const templateExercise = {
  id: "twe1",
  workoutId: "t1",
  exerciseId: "ex-1",
  order: 0,
  plannedSets: 3,
  plannedSetType: "normal" as const,
  dropSteps: 3,
  dropAmount: 20,
  dropUnit: "percent" as const,
  dropScope: "last" as const,
  updatedAt: null,
};

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }); // no debounced sync in the background
  await localDb.open();
  await applyResponse(response({ full: true, workouts: [template], workoutExercises: [templateExercise] }), []);
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  await localDb.delete();
});

describe("local writes", () => {
  it("start a session from a template and queue it, the sets with it", async () => {
    const id = (await startSessionFrom("t1"))!;
    const [we] = await localDb.workoutExercises.where("workoutId").equals(id).toArray();
    expect(we.exerciseId).toBe("ex-1");
    await logSetGroup({
      workoutId: id,
      workoutExerciseId: we.id,
      setType: "normal",
      unilateral: false,
      steps: [{ reps: 8, weight: 60, rpe: null, repsRight: null, weightRight: null }],
    });
    const kinds = (await localDb.outbox.toArray()).map((e) => e.kind).sort();
    expect(kinds).toEqual(["setLog.put", "workout.put", "workoutExercise.put"]);
    expect((await localDb.outbox.toArray()).every((e) => e.userId === "u1")).toBe(true);
  });

  it("drop a deleted workout's queued children, keep only its deletion", async () => {
    const id = (await startSessionFrom("t1"))!;
    await deleteWorkout(id);
    expect((await localDb.outbox.toArray()).map((e) => e.key)).toEqual([`workout:${id}`]);
    expect(await localDb.workoutExercises.where("workoutId").equals(id).count()).toBe(0);
  });
});

describe("add / change an exercise in a running session", () => {
  const curl = {
    id: "ex-2", name: "curl", category: "upper arms", bodyPart: "upper arms", equipment: "dumbbell",
    target: "biceps", secondaryMuscles: [], image: "", gifUrl: "",
  };
  const dip = { ...curl, id: "ex-3", name: "dip", target: "triceps" };

  async function session() {
    const id = (await startSessionFrom("t1"))!;
    const [first] = await localDb.workoutExercises.where("workoutId").equals(id).toArray();
    await localDb.outbox.clear();
    return { id, first };
  }
  const ordered = async (id: string) =>
    (await localDb.workoutExercises.where("workoutId").equals(id).sortBy("order")).map((we) => [we.exerciseId, we.order]);

  it("adds right after the exercise shown, with 3 normal sets, shifting the next ones", async () => {
    const { id, first } = await session();
    const curlWe = await addSessionExercise(id, first.id, curl);
    const dipWe = await addSessionExercise(id, first.id, dip);
    expect(await ordered(id)).toEqual([["ex-1", 0], ["ex-3", 1], ["ex-2", 2]]);
    const added = (await localDb.workoutExercises.get(dipWe))!;
    expect(added.plannedSets).toBe(3);
    expect(added.plannedSetType).toBe("normal");
    expect((await localDb.outbox.toArray()).map((e) => e.key).sort()).toEqual(
      [`workoutExercise:${curlWe}`, `workoutExercise:${dipWe}`].sort()
    );
    expect(await localDb.exercises.get("ex-3")).toEqual(dip);
  });

  it("changes an exercise in place: same plan, its sets gone and their deletion queued", async () => {
    const { id, first } = await session();
    await localDb.workoutExercises.update(first.id, { plannedSets: 5, plannedSetType: "drop" });
    await logSetGroup({
      workoutId: id,
      workoutExerciseId: first.id,
      setType: "normal",
      unilateral: false,
      steps: [{ reps: 8, weight: 60, rpe: null, repsRight: null, weightRight: null }],
    });
    const [set] = await localDb.setLogs.where("workoutExerciseId").equals(first.id).toArray();
    await changeSessionExercise(first.id, curl);
    const changed = (await localDb.workoutExercises.get(first.id))!;
    expect([changed.exerciseId, changed.plannedSets, changed.plannedSetType]).toEqual(["ex-2", 5, "drop"]);
    expect(await localDb.setLogs.where("workoutExerciseId").equals(first.id).count()).toBe(0);
    const outbox = await localDb.outbox.toArray();
    expect(outbox.find((e) => e.key === `setLog:${set.clientId}`)).toMatchObject({
      kind: "setLog.delete",
      workoutExerciseId: first.id,
    });
    expect(outbox.some((e) => e.key === `workoutExercise:${first.id}`)).toBe(true);
    expect(await localDb.exercises.get("ex-2")).toEqual(curl);
  });

  it("removes an exercise with its sets, the next ones moving up", async () => {
    const { id, first } = await session();
    const curlWe = await addSessionExercise(id, first.id, curl);
    const dipWe = await addSessionExercise(id, curlWe, dip);
    await logSetGroup({
      workoutId: id,
      workoutExerciseId: curlWe,
      setType: "normal",
      unilateral: false,
      steps: [{ reps: 8, weight: 12, rpe: null, repsRight: null, weightRight: null }],
    });
    await localDb.outbox.clear();
    await removeSessionExercise(curlWe);
    expect(await ordered(id)).toEqual([["ex-1", 0], ["ex-3", 1]]);
    expect(await localDb.setLogs.where("workoutExerciseId").equals(curlWe).count()).toBe(0);
    expect((await localDb.outbox.toArray()).map((e) => [e.key, e.kind]).sort()).toEqual([
      [`workoutExercise:${curlWe}`, "workoutExercise.delete"],
      [`workoutExercise:${dipWe}`, "workoutExercise.put"],
    ].sort());
  });

  it("drops the queued sets of a removed exercise that never reached the server", async () => {
    const { id, first } = await session();
    const curlWe = await addSessionExercise(id, first.id, curl);
    await logSetGroup({
      workoutId: id,
      workoutExerciseId: curlWe,
      setType: "normal",
      unilateral: false,
      steps: [{ reps: 8, weight: 12, rpe: null, repsRight: null, weightRight: null }],
    });
    await removeSessionExercise(curlWe);
    expect((await localDb.outbox.toArray()).some((e) => e.kind === "setLog.put")).toBe(false);
  });

  it("never removes the last exercise of a session", async () => {
    const { first } = await session();
    await expect(removeSessionExercise(first.id)).rejects.toThrow();
    expect(await localDb.workoutExercises.get(first.id)).toBeDefined();
  });

  it("brings the session back to its template, keeping the sets of the exercises it keeps", async () => {
    const { id, first } = await session();
    expect((await loadTemplateReset(id))?.reset.changed).toBe(false);
    await logSetGroup({
      workoutId: id,
      workoutExerciseId: first.id,
      setType: "normal",
      unilateral: false,
      steps: [{ reps: 8, weight: 60, rpe: null, repsRight: null, weightRight: null }],
    });
    const curlWe = await addSessionExercise(id, first.id, curl);
    await logSetGroup({
      workoutId: id,
      workoutExerciseId: curlWe,
      setType: "normal",
      unilateral: false,
      steps: [{ reps: 10, weight: 12, rpe: null, repsRight: null, weightRight: null }],
    });
    await localDb.workoutExercises.update(first.id, { plannedSets: 6 });
    const before = (await loadTemplateReset(id))!;
    expect(before.reset.changed).toBe(true);
    expect(before.lostSets).toBe(1);

    await localDb.outbox.clear();
    await resetSessionToTemplate(id);
    expect(await ordered(id)).toEqual([["ex-1", 0]]);
    expect((await localDb.workoutExercises.get(first.id))?.plannedSets).toBe(3);
    expect(await localDb.setLogs.where("workoutExerciseId").equals(first.id).count()).toBe(1);
    expect(await localDb.setLogs.where("workoutExerciseId").equals(curlWe).count()).toBe(0);
    expect((await localDb.outbox.toArray()).map((e) => [e.key, e.kind]).sort()).toEqual([
      [`workoutExercise:${curlWe}`, "workoutExercise.delete"],
      [`workoutExercise:${first.id}`, "workoutExercise.put"],
    ].sort());
    expect((await loadTemplateReset(id))?.reset.changed).toBe(false);
  });

  it("recreates an exercise of the template that was changed, empty", async () => {
    const { id, first } = await session();
    await changeSessionExercise(first.id, curl);
    await resetSessionToTemplate(id);
    const rows = await localDb.workoutExercises.where("workoutId").equals(id).toArray();
    expect(rows.map((r) => [r.exerciseId, r.order, r.plannedSets])).toEqual([["ex-1", 0, 3]]);
    expect(rows[0].id).not.toBe(first.id);
  });

  it("has no reset for a session whose template is gone", async () => {
    const { id } = await session();
    await localDb.workouts.delete("t1");
    expect(await loadTemplateReset(id)).toBeNull();
  });

  it("switches an exercise to distance for this session only", async () => {
    await localDb.workoutExercises.update("twe1", { trackMode: "duration", plannedDurationSec: 1200 });
    const { id, first } = await session();
    await localDb.outbox.clear();
    await setSessionTrackMode(first.id, "distance");
    expect(await localDb.workoutExercises.get(first.id)).toMatchObject({ trackMode: "distance", plannedDurationSec: 1200 });
    expect(await localDb.workoutExercises.get("twe1")).toMatchObject({ trackMode: "duration" });
    expect((await localDb.outbox.toArray()).map((e) => e.key)).toEqual([`workoutExercise:${first.id}`]);
    // « Revenir à la séance type » puts the time back.
    await resetSessionToTemplate(id);
    expect(await localDb.workoutExercises.get(first.id)).toMatchObject({ trackMode: "duration", plannedDurationSec: 1200 });
  });

  it("never touches a template", async () => {
    await expect(setSessionTrackMode("twe1", "distance")).rejects.toThrow();
    await expect(resetSessionToTemplate("t1")).rejects.toThrow();
    await expect(removeSessionExercise("twe1")).rejects.toThrow();
    await expect(addSessionExercise("t1", "twe1", curl)).rejects.toThrow();
    await expect(changeSessionExercise("twe1", curl)).rejects.toThrow();
    expect(await localDb.workoutExercises.get("twe1")).toMatchObject({ exerciseId: "ex-1" });
  });
});

describe("applyResponse", () => {
  it("keeps an entry edited while its request was in flight", async () => {
    const id = (await startSessionFrom("t1"))!;
    const batch = await localDb.outbox.toArray();
    await localDb.outbox.update(`workout:${id}`, { clientUpdatedAt: "2099-01-01T00:00:00.000Z" });
    await applyResponse(response({ acked: batch.map((e) => e.key) }), batch);
    expect((await localDb.outbox.toArray()).map((e) => e.key)).toEqual([`workout:${id}`]);
  });

  it("never overwrites a row that has a queued edit", async () => {
    await localDb.setLogs.put({
      clientId: "s1",
      workoutId: "t1",
      workoutExerciseId: "twe1",
      setNumber: 1,
      setType: "normal",
      dropIndex: 0,
      unilateral: false,
      reps: 8,
      weight: 60,
      repsRight: null,
      weightRight: null,
      rpe: null,
      note: null,
      createdAt: "2026-12-01T09:00:00.000Z",
      syncedAt: "2026-12-01T09:00:00.000Z",
    });
    await updateSet("s1", { weight: 70 });
    const server = { ...(await localDb.setLogs.get("s1"))!, weight: 50, updatedAt: null };
    await applyResponse(response({ setLogs: [server] }), []);
    expect((await localDb.setLogs.get("s1"))?.weight).toBe(70);
  });

  it("applies deletions from other devices, cascading to children", async () => {
    await applyResponse(response({ tombstones: [{ entity: "workout", entityId: "t1" }] }), []);
    expect(await localDb.workouts.count()).toBe(0);
    expect(await localDb.workoutExercises.count()).toBe(0);
  });

  it("full resync replaces synced rows but keeps pending ones", async () => {
    const id = (await startSessionFrom("t1"))!;
    await applyResponse(response({ full: true, workouts: [{ ...template, name: "Push v2" }] }), []);
    expect((await localDb.workouts.get("t1"))?.name).toBe("Push v2");
    expect(await localDb.workouts.get(id)).toBeDefined();
    expect(await localDb.workoutExercises.get("twe1")).toBeUndefined();
  });
});

describe("exercise notes", () => {
  it("saves a note locally and queues it once, an unchanged save queues nothing", async () => {
    await setExerciseNote("ex-1", " Cran 4 ");
    expect(await localDb.exerciseNotes.get("ex-1")).toEqual({ exerciseId: "ex-1", text: "Cran 4" });
    await localDb.outbox.clear();
    await setExerciseNote("ex-1", "Cran 4");
    expect(await localDb.outbox.count()).toBe(0);
  });

  it("keeps a pending note over the server's, takes the server's otherwise", async () => {
    await setExerciseNote("ex-1", "Local");
    await applyResponse(response({ exerciseNotes: [{ exerciseId: "ex-1", text: "Serveur" }, { exerciseId: "ex-2", text: "Autre" }] }), []);
    expect((await localDb.exerciseNotes.get("ex-1"))?.text).toBe("Local");
    expect((await localDb.exerciseNotes.get("ex-2"))?.text).toBe("Autre");
  });

  it("a full resync drops synced notes the server no longer has, keeps pending ones", async () => {
    await localDb.exerciseNotes.put({ exerciseId: "ex-9", text: "Effacée ailleurs" });
    await setExerciseNote("ex-1", "En attente");
    await applyResponse(response({ full: true }), []);
    expect(await localDb.exerciseNotes.get("ex-9")).toBeUndefined();
    expect((await localDb.exerciseNotes.get("ex-1"))?.text).toBe("En attente");
  });
});

describe("takeBatch", () => {
  const entry = (kind: OutboxEntry["kind"], id: string, workoutExerciseId?: string): OutboxEntry => ({
    key: `${kind.split(".")[0]}:${id}`,
    kind,
    id,
    workoutExerciseId,
    clientUpdatedAt: "2026-12-01T10:00:00.000Z",
    userId: "u1",
  });

  it("sends parents first and keeps a workout exercise's sets together", () => {
    const sets = Array.from({ length: 499 }, (_, i) => entry("setLog.put", `a${i}`, "weA"));
    const batch = takeBatch([entry("setLog.put", "b1", "weB"), entry("setLog.put", "b2", "weB"), ...sets, entry("workout.put", "w")]);
    expect(batch[0].kind).toBe("workout.put");
    expect(batch.length).toBe(500);
    expect(batch.some((e) => e.workoutExerciseId === "weB")).toBe(false);
  });
});

describe("syncNow", () => {
  it("lets the other edits through when the server refuses one, which stays here", async () => {
    await startSessionFrom("t1");
    const [refused, accepted] = (await localDb.outbox.toArray()).map((e) => e.key);
    const answer = (partial: Partial<SyncResponse>) => vi.stubGlobal("fetch", vi.fn(async () => Response.json(response(partial))));
    answer({ acked: [accepted], rejected: [{ key: refused, field: "reps", code: "invalid_type" }] });
    await syncNow();
    expect((await localDb.outbox.toArray()).map((e) => e.key)).toEqual([refused]);
    expect(syncStatus.get()).toMatchObject({ state: "idle", rejected: { count: 1, field: "reps" } });
    // The server updated: it goes through, nothing lost.
    answer({ acked: [refused], rejected: [] });
    await syncNow();
    expect(await localDb.outbox.count()).toBe(0);
    expect(syncStatus.get().rejected).toBeNull();
  });

  it("keeps the outbox and the local data while the address isn't confirmed", async () => {
    await startSessionFrom("t1");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "email-unverified" }, { status: 403 })));
    await syncNow();
    expect(syncStatus.get().state).toBe("unverified");
    expect(await localDb.outbox.count()).toBe(2);
    expect(await localDb.workouts.get("t1")).toBeDefined();
  });

  it("tells the HTTP code of a failed sync", async () => {
    await startSessionFrom("t1");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "x" }, { status: 500 })));
    await syncNow();
    expect(syncStatus.get()).toMatchObject({ state: "error", errorCode: 500 });
    expect(await localDb.outbox.count()).toBe(2);
  });

  it("keeps the outbox when the session has expired", async () => {
    await startSessionFrom("t1");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("unauthorized", { status: 401 })));
    await syncNow();
    expect(await localDb.outbox.count()).toBe(2);
  });

  it("on another account, drops the local copy, keeps the outbox and resyncs in full", async () => {
    await startSessionFrom("t1");
    const bodies: { userId: string | null; since: string | null }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const body = JSON.parse(init.body as string);
        bodies.push(body);
        if (body.userId === "u1") {
          return Response.json({ error: "account-mismatch", userId: "u2" }, { status: 409 });
        }
        return Response.json(response({ userId: "u2", full: true }));
      })
    );
    await syncNow();
    expect(bodies.map((b) => [b.userId, b.since])).toEqual([
      ["u1", "2026-12-01T10:00:00.000Z"],
      ["u2", null],
    ]);
    expect(await localDb.outbox.count()).toBe(2); // still u1's
    expect(await localDb.workouts.get("t1")).toBeUndefined();
  });
});

describe("withSyncPaused", () => {
  it("holds the syncs asked meanwhile, then runs them, even after a failure", async () => {
    const fetched = vi.fn(async () => Response.json(response()));
    vi.stubGlobal("fetch", fetched);
    let end!: (e: Error) => void;
    const work = withSyncPaused(() => new Promise<void>((_, reject) => (end = reject)));
    void syncNow();
    await new Promise((r) => setImmediate(r));
    expect(fetched).not.toHaveBeenCalled();
    end(new Error("x"));
    await expect(work).rejects.toThrow("x");
    await syncNow();
    expect(fetched).toHaveBeenCalled();
  });
});

describe("two accounts on one device", () => {
  const sent: { userId: string | null; keys: string[] }[] = [];
  /** The server with `userId` signed in: accepts everything, holds nothing. */
  function signInAs(userId: string) {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const body = JSON.parse(init.body as string) as { userId: string | null; since: string | null; ops: SyncOp[] };
        if (body.userId && body.userId !== userId) return Response.json({ error: "account-mismatch", userId }, { status: 409 });
        sent.push({ userId, keys: body.ops.map(opKey) });
        return Response.json(response({ userId, full: !body.since, acked: body.ops.map(opKey) }));
      })
    );
    return syncNow();
  }
  const sentBy = (userId: string) => sent.filter((s) => s.userId === userId).flatMap((s) => s.keys).sort();
  beforeEach(() => void (sent.length = 0));

  async function unsentSession() {
    const id = (await startSessionFrom("t1"))!;
    const [we] = await localDb.workoutExercises.where("workoutId").equals(id).toArray();
    const steps = [{ reps: 8.5, weight: 60, rpe: null, repsRight: null, weightRight: null }];
    await logSetGroup({ workoutId: id, workoutExerciseId: we.id, setType: "normal", unilateral: false, steps });
    await setExerciseNote("ex-1", "siège 4");
    return (await localDb.outbox.toCollection().primaryKeys()).sort();
  }

  // The session expired or was signed out elsewhere, or the button was used.
  it.each([["the session was signed out", false], ["a logout", true]])("never sends nor loses the first one's edits after %s", async (_, logout) => {
    const keys = await unsentSession();
    expect(keys).toHaveLength(4);
    if (logout) await clearLocalData();

    await signInAs("u2");
    expect(sentBy("u2")).toEqual([]);
    expect(await pendingCount()).toBe(0);
    expect(await localDb.setLogs.count()).toBe(0);
    // The same exercise's note, by the second account.
    await setExerciseNote("ex-1", "siège 9");
    await syncNow();
    expect(sentBy("u2")).toEqual(["exerciseNote:ex-1"]);

    if (logout) await clearLocalData();
    await signInAs("u1");
    expect(sentBy("u1")).toEqual(keys);
    expect(sentBy("u2")).toEqual(["exerciseNote:ex-1"]);
    expect(await localDb.outbox.count()).toBe(0);
  });

  it("puts the first one's data back as it was", async () => {
    await unsentSession();
    await clearLocalData("u2");
    await setExerciseNote("ex-1", "siège 9");
    await clearLocalData("u1");
    await applyResponse(response({ full: true }), []);
    expect(await localDb.setLogs.toArray()).toMatchObject([{ reps: 8.5, weight: 60 }]);
    expect(await localDb.exerciseNotes.get("ex-1")).toEqual({ exerciseId: "ex-1", text: "siège 4" });
    expect(await pendingCount()).toBe(4);
  });
});

describe("slow network", () => {
  afterEach(() => markNetworkOk());

  it("a failed request flags the network slow and keeps the outbox", async () => {
    await startSessionFrom("t1");
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    await syncNow();
    expect(isNetworkSlow()).toBe(true);
    expect(syncStatus.get().state).toBe("offline");
    expect(await localDb.outbox.count()).toBe(2);
  });

  it("gives up on a request that hangs", async () => {
    let called!: () => void;
    const fetching = new Promise<void>((r) => (called = r));
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init: RequestInit) => {
        called();
        return new Promise<Response>((_resolve, reject) =>
          init.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))
        );
      })
    );
    const done = syncNow();
    await fetching;
    await vi.advanceTimersByTimeAsync(SYNC_TIMEOUT_MS);
    await done;
    expect(isNetworkSlow()).toBe(true);
    expect(syncStatus.get().state).toBe("offline");
  });

  it("a quick answer clears it", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    await syncNow();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(response())));
    await syncNow();
    expect(isNetworkSlow()).toBe(false);
    expect(syncStatus.get().state).toBe("idle");
  });
});
