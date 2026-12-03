import { describe, expect, it } from "vitest";
import { createAddQueue } from "./addQueue";

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("createAddQueue — the desktop editor's adds", () => {
  it("ignores a key already waiting (double click on +)", async () => {
    const calls: string[] = [];
    const q = createAddQueue(async (key: string) => {
      calls.push(key);
      await tick();
    });
    expect(q.enqueue("bench")).toBe(true);
    expect(q.enqueue("bench")).toBe(false);
    await q.idle();
    expect(calls).toEqual(["bench"]);
  });

  it("runs adds one after the other, so the server numbers them in turn", async () => {
    const log: string[] = [];
    const q = createAddQueue(async (key: string) => {
      log.push(`start ${key}`);
      await tick();
      log.push(`end ${key}`);
    });
    q.enqueue("a");
    q.enqueue("b");
    expect(q.pending()).toEqual(new Set(["a", "b"]));
    await q.idle();
    expect(log).toEqual(["start a", "end a", "start b", "end b"]);
    expect(q.pending()).toEqual(new Set());
  });

  it("goes on after a failed add", async () => {
    const done: string[] = [];
    const q = createAddQueue(async (key: string) => {
      if (key === "a") throw new Error("offline");
      done.push(key);
    });
    q.enqueue("a");
    q.enqueue("b");
    await q.idle();
    expect(done).toEqual(["b"]);
  });
});
