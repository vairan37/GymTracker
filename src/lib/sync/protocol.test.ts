import { describe, expect, it } from "vitest";
import { readSyncRequest } from "./protocol";

const at = "2026-12-31T10:00:00.000Z";
const put = (id: string, patch: object = {}) => ({
  kind: "setLog.put",
  id,
  clientUpdatedAt: at,
  data: {
    workoutExerciseId: "we1",
    setNumber: 1,
    setType: "normal",
    dropIndex: 0,
    unilateral: false,
    reps: 8,
    weight: 62.5,
    repsRight: null,
    weightRight: null,
    rpe: null,
    note: null,
    createdAt: at,
    ...patch,
  },
});
const read = (ops: unknown[]) => readSyncRequest({ userId: null, since: null, ops })!;

describe("readSyncRequest", () => {
  it("keeps half reps as they are, on both sides", () => {
    const { request, rejected } = read([put("s1", { reps: 8.5, repsRight: 7.5 })]);
    expect(rejected).toEqual([]);
    expect(request.ops[0]).toMatchObject({ data: { reps: 8.5, repsRight: 7.5 } });
  });

  it("sets an invalid op aside, names its field, and lets the others through", () => {
    const { request, rejected } = read([put("s1"), put("s2", { reps: -1 }), put("s3", { reps: "8" }), put("s4")]);
    expect(request.ops.map((o) => o.id)).toEqual(["s1", "s4"]);
    expect(rejected.map((r) => [r.key, r.field])).toEqual([["setLog:s2", "reps"], ["setLog:s3", "reps"]]);
  });

  it("never repeats the refused value", () => {
    const { rejected } = read([put("s1", { note: "secret".repeat(100) })]);
    expect(rejected[0].field).toBe("note");
    expect(JSON.stringify(rejected)).not.toContain("secret");
  });

  it("survives an op it can't even name, and refuses an unreadable request", () => {
    expect(read([null, { kind: "nope", id: "x" }]).rejected.map((r) => r.key)).toEqual([null, "nope:x"]);
    expect(readSyncRequest(null)).toBeNull();
    expect(readSyncRequest({ since: "hier", ops: [] })).toBeNull();
  });
});
