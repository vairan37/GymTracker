import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/test/sqlite";
import { DAILY_LIMIT } from "@/lib/feedback/constants";
import {
  SENDING_LEASE_MS,
  acceptFeatureRequest,
  createFeatureRequest,
  listFeatureRequests,
  rejectFeatureRequest,
} from "./feedback";
import type { NotionPages } from "./notion";

let db: Awaited<ReturnType<typeof createTestDb>>;
beforeEach(async () => {
  vi.stubEnv("NOTION_TOKEN", "secret_test");
  vi.stubEnv("NOTION_TICKETS_DATA_SOURCE_ID", "ds-1");
  db = await createTestDb();
  await db.prisma.user.create({ data: { id: "u1", email: "u1@t", passwordHash: "x" } });
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await db.cleanup();
});

const INPUT = { page: "workouts", category: "feature", title: "Trier les séances", description: "Par date." } as const;
const ACCEPT = { title: "Trier les séances", userStory: "En tant que sportif, je veux trier…" };

/** A Notion fake: never calls the network. */
function fakeNotion(impl: () => Promise<{ id: string }> = async () => ({ id: "notion-page-1" })) {
  const create = vi.fn(impl);
  return { notion: { pages: { create } } as unknown as NotionPages, create };
}

async function newRequest() {
  const res = await createFeatureRequest(db.prisma, "u1", INPUT);
  if (!res.ok) throw new Error("not created");
  return res.id;
}

describe("createFeatureRequest", () => {
  it("stores a pending request", async () => {
    const id = await newRequest();
    const row = await db.prisma.featureRequest.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ ...INPUT, status: "pending", notionPageId: null });
  });

  it(`refuses the ${DAILY_LIMIT + 1}th request within 24 hours, not after`, async () => {
    const start = new Date("2026-12-22T10:00:00Z");
    for (let i = 0; i < DAILY_LIMIT; i++) {
      expect((await createFeatureRequest(db.prisma, "u1", INPUT, start)).ok).toBe(true);
    }
    const sameDay = new Date(start.getTime() + 23 * 3600_000);
    expect(await createFeatureRequest(db.prisma, "u1", INPUT, sameDay)).toEqual({ ok: false, reason: "rate_limited" });
    const nextDay = new Date(start.getTime() + 24 * 3600_000 + 1);
    expect((await createFeatureRequest(db.prisma, "u1", INPUT, nextDay)).ok).toBe(true);
  });
});

describe("acceptFeatureRequest", () => {
  it("creates the ticket and marks the request accepted", async () => {
    const id = await newRequest();
    const { notion, create } = fakeNotion();
    expect(await acceptFeatureRequest(db.prisma, id, ACCEPT, notion)).toEqual({ ok: true, notionPageId: "notion-page-1" });
    expect(create).toHaveBeenCalledTimes(1);
    const row = await db.prisma.featureRequest.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ status: "accepted", notionPageId: "notion-page-1", userStory: ACCEPT.userStory, sendingAt: null });
    expect(row.reviewedAt).not.toBeNull();
  });

  it("sends one ticket on a double click", async () => {
    const id = await newRequest();
    let release!: () => void;
    const { notion, create } = fakeNotion(
      () => new Promise((resolve) => (release = () => resolve({ id: "notion-page-1" })))
    );
    const first = acceptFeatureRequest(db.prisma, id, ACCEPT, notion);
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    const second = await acceptFeatureRequest(db.prisma, id, ACCEPT, notion);
    expect(second).toEqual({ ok: false, reason: "in_progress" });
    release();
    expect((await first).ok).toBe(true);
    expect(await acceptFeatureRequest(db.prisma, id, ACCEPT, notion)).toEqual({ ok: false, reason: "already_reviewed" });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("keeps the request pending with the error, and a retry sends it", async () => {
    const id = await newRequest();
    const failing = fakeNotion(async () => {
      throw new Error("Could not find data source");
    });
    expect(await acceptFeatureRequest(db.prisma, id, ACCEPT, failing.notion)).toEqual({
      ok: false,
      reason: "notion_error",
      message: "Could not find data source",
    });
    let row = await db.prisma.featureRequest.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ status: "pending", notionSyncError: "Could not find data source", sendingAt: null });

    const { notion } = fakeNotion();
    expect((await acceptFeatureRequest(db.prisma, id, ACCEPT, notion)).ok).toBe(true);
    row = await db.prisma.featureRequest.findUniqueOrThrow({ where: { id } });
    expect(row).toMatchObject({ status: "accepted", notionSyncError: null });
  });

  it("frees a claim whose Notion call was lost, once the lease is over", async () => {
    const id = await newRequest();
    const now = new Date();
    await db.prisma.featureRequest.update({ where: { id }, data: { sendingAt: now } });
    const { notion } = fakeNotion();
    expect(await acceptFeatureRequest(db.prisma, id, ACCEPT, notion, now)).toEqual({ ok: false, reason: "in_progress" });
    const later = new Date(now.getTime() + SENDING_LEASE_MS + 1);
    expect((await acceptFeatureRequest(db.prisma, id, ACCEPT, notion, later)).ok).toBe(true);
  });

  it("never sends a request that already has a ticket", async () => {
    const id = await newRequest();
    await db.prisma.featureRequest.update({ where: { id }, data: { notionPageId: "existing" } });
    const { notion, create } = fakeNotion();
    expect(await acceptFeatureRequest(db.prisma, id, ACCEPT, notion)).toEqual({ ok: false, reason: "already_reviewed" });
    expect(create).not.toHaveBeenCalled();
  });

  it("answers not_found for an unknown id", async () => {
    const { notion } = fakeNotion();
    expect(await acceptFeatureRequest(db.prisma, "nope", ACCEPT, notion)).toEqual({ ok: false, reason: "not_found" });
  });
});

describe("rejectFeatureRequest", () => {
  it("rejects a pending request once, without Notion", async () => {
    const id = await newRequest();
    expect(await rejectFeatureRequest(db.prisma, id)).toEqual({ ok: true });
    expect(await rejectFeatureRequest(db.prisma, id)).toEqual({ ok: false, reason: "already_reviewed" });
    const row = await db.prisma.featureRequest.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe("rejected");
  });
});

describe("listFeatureRequests", () => {
  it("filters by status, page and category", async () => {
    await newRequest();
    await createFeatureRequest(db.prisma, "u1", { ...INPUT, page: "stats", category: "bug" } as const);
    const rejected = await newRequest();
    await rejectFeatureRequest(db.prisma, rejected);

    expect(await listFeatureRequests(db.prisma, { status: "pending" })).toHaveLength(2);
    expect(await listFeatureRequests(db.prisma, { status: "pending", page: "stats" })).toHaveLength(1);
    expect(await listFeatureRequests(db.prisma, { status: "pending", category: "feature" })).toHaveLength(1);
    expect(await listFeatureRequests(db.prisma, { status: "rejected" })).toHaveLength(1);
  });
});
