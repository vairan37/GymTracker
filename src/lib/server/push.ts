import webpush from "web-push";
import { Client, Receiver } from "@upstash/qstash";
import { prisma } from "@/lib/db";
import { callbackBaseUrl, restDelaySeconds, vapidSubject } from "./pushTiming";

/**
 * "Rest over" notification: when a set is logged, QStash is asked to call
 * /api/push/fire once the rest ends, and that route sends a Web Push to the
 * device that started the timer. The push arrives with the screen off or
 * another app open, which the page itself can't do (it is paused).
 *
 * Env: NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT,
 * QSTASH_TOKEN, QSTASH_CURRENT_SIGNING_KEY, QSTASH_NEXT_SIGNING_KEY (and
 * QSTASH_URL outside the default region).
 * Without them every call is a no-op and the in-app timer still works.
 */

export const REST_PUSH_TITLE = "Repos terminé";
export const REST_PUSH_BODY = "C'est reparti pour la série suivante 💪";

export interface RestPushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

function pushConfigured(): boolean {
  return !!(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

function qstash(): Client | null {
  const token = process.env.QSTASH_TOKEN;
  // QSTASH_URL: the region endpoint Upstash shows next to the token, if not the default.
  return token ? new Client({ token, baseUrl: process.env.QSTASH_URL || undefined }) : null;
}

export function restPushAvailable(): boolean {
  return pushConfigured() && !!process.env.QSTASH_TOKEN && !!callbackBaseUrl();
}

/** Cancels a push waiting at QStash. Never throws. */
export async function cancelMessage(messageId: string | null) {
  const client = qstash();
  if (!client || !messageId) return;
  try {
    await client.messages.delete(messageId);
  } catch {
    // Already delivered or expired: nothing left to cancel.
  }
}

/**
 * Schedules the « Repos terminé » push for `endAt` through QStash, replacing
 * any pending one for this device.
 *
 * @param endpoint - The device's push subscription endpoint.
 * @param endAt - End of the rest, in milliseconds since the epoch (device
 *   clock, already checked by the route).
 * @param url - In-app path opened when the notification is tapped.
 * @returns `scheduled: false` with the reason when push isn't configured on
 *   this deployment or the device isn't subscribed.
 * @throws If QStash rejects the message (network, quota).
 */
export async function scheduleRestPush(userId: string, endpoint: string, endAt: number, url: string) {
  const client = qstash();
  const base = callbackBaseUrl();
  if (!client || !base || !pushConfigured()) return { scheduled: false as const, reason: "not-configured" };

  const sub = await prisma.pushSubscription.findFirst({ where: { endpoint, userId } });
  if (!sub) return { scheduled: false as const, reason: "unknown-subscription" };

  await cancelMessage(sub.restMessageId);

  // Previews sit behind Vercel's deployment protection: let QStash through.
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const { messageId } = await client.publishJSON({
    url: `${base}/api/push/fire`,
    body: { subscriptionId: sub.id, url },
    delay: restDelaySeconds(endAt, Date.now()),
    retries: 1,
    headers: bypass ? { "x-vercel-protection-bypass": bypass } : undefined,
  });

  await prisma.pushSubscription.update({ where: { id: sub.id }, data: { restMessageId: messageId } });
  return { scheduled: true as const };
}

export async function cancelRestPush(userId: string, endpoint: string) {
  const sub = await prisma.pushSubscription.findFirst({ where: { endpoint, userId } });
  if (!sub?.restMessageId) return;
  await cancelMessage(sub.restMessageId);
  await prisma.pushSubscription.update({ where: { id: sub.id }, data: { restMessageId: null } });
}

/**
 * Checks the QStash signature of a /api/push/fire call, the only thing
 * proving the call comes from our own scheduled message.
 *
 * @param signature - The `upstash-signature` header.
 * @param body - The raw request body, exactly as received.
 * @returns `false` when the header or the signing keys are missing, or the
 *   signature doesn't match: never throws.
 */
export async function verifyQStash(signature: string | null, body: string): Promise<boolean> {
  const current = process.env.QSTASH_CURRENT_SIGNING_KEY;
  const next = process.env.QSTASH_NEXT_SIGNING_KEY;
  if (!signature || !current || !next) return false;
  try {
    return await new Receiver({ currentSigningKey: current, nextSigningKey: next }).verify({ signature, body });
  } catch {
    return false;
  }
}

/**
 * Sends the push for a fired QStash message. `messageId` must still be the
 * pending one: a message cancelled too late (skip, +15 s) is ignored.
 */
export async function fireRestPush(subscriptionId: string, messageId: string | null, url: string) {
  if (!pushConfigured()) return "not-configured";
  const sub = await prisma.pushSubscription.findUnique({ where: { id: subscriptionId } });
  if (!sub) return "gone";
  if (messageId && sub.restMessageId !== messageId) return "stale";

  webpush.setVapidDetails(
    vapidSubject(process.env.VAPID_SUBJECT),
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );
  const payload: RestPushPayload = { title: REST_PUSH_TITLE, body: REST_PUSH_BODY, url, tag: "rest-timer" };
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 60, urgency: "high" }
    );
  } catch (err) {
    const status = typeof err === "object" && err !== null && "statusCode" in err ? err.statusCode : undefined;
    // The browser dropped the subscription (uninstalled, permission revoked).
    if (status === 404 || status === 410) {
      await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
      return "gone";
    }
    throw err;
  }
  await prisma.pushSubscription.update({ where: { id: sub.id }, data: { restMessageId: null } });
  return "sent";
}
