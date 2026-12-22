import type { PrismaClient } from "@/generated/prisma";
import { DAILY_LIMIT } from "@/lib/feedback/constants";
import type { FeedbackFilters } from "@/lib/feedback/schema";
import type { z } from "zod";
import type { feedbackAcceptSchema, feedbackCreateSchema } from "@/lib/feedback/schema";
import { createTicket, type NotionPages } from "./notion";

const DAY_MS = 24 * 60 * 60 * 1000;
/**
 * How long a claim for a Notion call holds. Past it, the call is taken as
 * lost (the function was cut off) and the request can be sent again.
 */
export const SENDING_LEASE_MS = 2 * 60 * 1000;

export type CreateResult = { ok: true; id: string } | { ok: false; reason: "rate_limited" };

/** Stores a request as pending; at most DAILY_LIMIT per user over 24 hours. */
export async function createFeatureRequest(
  prisma: PrismaClient,
  userId: string,
  input: z.infer<typeof feedbackCreateSchema>,
  now = new Date()
): Promise<CreateResult> {
  const recent = await prisma.featureRequest.count({
    where: { userId, createdAt: { gt: new Date(now.getTime() - DAY_MS) } },
  });
  if (recent >= DAILY_LIMIT) return { ok: false, reason: "rate_limited" };
  const row = await prisma.featureRequest.create({
    data: { userId, ...input, createdAt: now },
    select: { id: true },
  });
  return { ok: true, id: row.id };
}

export const featureRequestSelect = {
  id: true,
  page: true,
  category: true,
  title: true,
  description: true,
  status: true,
  userStory: true,
  notionPageId: true,
  notionSyncError: true,
  createdAt: true,
  reviewedAt: true,
} as const;

/** The admin list, newest first. No user data: the admin page needs none. */
export function listFeatureRequests(prisma: PrismaClient, filters: FeedbackFilters) {
  return prisma.featureRequest.findMany({
    where: {
      status: filters.status,
      ...(filters.page && { page: filters.page }),
      ...(filters.category && { category: filters.category }),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: featureRequestSelect,
  });
}

/** Only a pending request with no ticket and no Notion call in flight can be sent or rejected. */
function claimable(id: string, now: Date) {
  return {
    id,
    status: "pending",
    notionPageId: null,
    OR: [{ sendingAt: null }, { sendingAt: { lt: new Date(now.getTime() - SENDING_LEASE_MS) } }],
  };
}

export type ReviewFailure = "not_found" | "already_reviewed" | "in_progress";

async function failureReason(prisma: PrismaClient, id: string): Promise<ReviewFailure> {
  const row = await prisma.featureRequest.findUnique({
    where: { id },
    select: { status: true, notionPageId: true },
  });
  if (!row) return "not_found";
  if (row.status !== "pending" || row.notionPageId) return "already_reviewed";
  return "in_progress";
}

export type AcceptResult =
  | { ok: true; notionPageId: string }
  | { ok: false; reason: ReviewFailure }
  | { ok: false; reason: "notion_error"; message: string };

/**
 * Accepts a request (or retries a failed send): claims it atomically, so a
 * double click creates one ticket, then creates the Notion ticket. On a
 * Notion error the request stays pending with the error stored.
 */
export async function acceptFeatureRequest(
  prisma: PrismaClient,
  id: string,
  input: z.infer<typeof feedbackAcceptSchema>,
  notion?: NotionPages,
  now = new Date()
): Promise<AcceptResult> {
  const claim = await prisma.featureRequest.updateMany({
    where: claimable(id, now),
    data: { sendingAt: now, title: input.title, userStory: input.userStory, notionSyncError: null },
  });
  if (claim.count === 0) return { ok: false, reason: await failureReason(prisma, id) };

  const row = await prisma.featureRequest.findUniqueOrThrow({
    where: { id },
    select: { page: true, category: true, description: true },
  });

  let notionPageId: string;
  try {
    notionPageId = await createTicket({ ...row, title: input.title, userStory: input.userStory }, notion);
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).slice(0, 500) || "Erreur Notion inconnue.";
    await prisma.featureRequest.update({
      where: { id },
      data: { notionSyncError: message, sendingAt: null },
    });
    return { ok: false, reason: "notion_error", message };
  }

  await prisma.featureRequest.update({
    where: { id },
    data: { status: "accepted", notionPageId, reviewedAt: new Date(), sendingAt: null, notionSyncError: null },
  });
  return { ok: true, notionPageId };
}

/** Rejects a pending request; Notion is never called. */
export async function rejectFeatureRequest(
  prisma: PrismaClient,
  id: string,
  now = new Date()
): Promise<{ ok: true } | { ok: false; reason: ReviewFailure }> {
  const res = await prisma.featureRequest.updateMany({
    where: claimable(id, now),
    data: { status: "rejected", reviewedAt: now },
  });
  return res.count === 1 ? { ok: true } : { ok: false, reason: await failureReason(prisma, id) };
}
