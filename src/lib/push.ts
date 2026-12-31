"use client";

/**
 * Browser half of the "rest over" notification (server half:
 * src/lib/server/push.ts). Push needs the service worker, which is only
 * registered in production builds: in `next dev` everything here reports
 * "unsupported" and the in-app timer works alone.
 */

export type PushState = "unsupported" | "needs-install" | "denied" | "off" | "on";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isStandalone(): boolean {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Why push is "unsupported", shown under the switch to tell the cases apart. */
export let pushDiagnostic = "";

/** Registration without waiting: `serviceWorker.ready` never settles in dev. */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

/**
 * The worker RegisterServiceWorker should have installed; registers it here
 * when it is missing so a failure comes with its reason.
 */
async function ensureRegistration(): Promise<ServiceWorkerRegistration | null> {
  const existing = await registration();
  if (existing || process.env.NODE_ENV !== "production") return existing;
  try {
    return await navigator.serviceWorker.register("/sw.js");
  } catch (err) {
    pushDiagnostic = `service worker : ${(err instanceof Error && err.message) || String(err)}`;
    return null;
  }
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await registration();
  return (await reg?.pushManager?.getSubscription()) ?? null;
}

export async function getPushState(): Promise<PushState> {
  if (typeof window === "undefined") return "unsupported";
  // iOS only offers push to the app added to the home screen.
  if (isIos() && !isStandalone()) return "needs-install";
  pushDiagnostic = "";
  if (!VAPID_PUBLIC_KEY) {
    pushDiagnostic = "clé VAPID absente du build";
    return "unsupported";
  }
  if (!("serviceWorker" in navigator)) {
    pushDiagnostic = "service worker non géré (page non sécurisée ?)";
    return "unsupported";
  }
  if (!("PushManager" in window) || !("Notification" in window)) {
    pushDiagnostic = "API Push absente";
    return "unsupported";
  }
  if (!(await ensureRegistration())) {
    pushDiagnostic ||= "service worker non enregistré";
    return "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  return (await currentSubscription()) ? "on" : "off";
}

/** Must run from a tap (iOS refuses the permission prompt otherwise). */
export async function enablePush(): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return permission === "denied" ? "denied" : "off";
  const reg = await ensureRegistration();
  if (!reg) return "unsupported";
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    }));
  const res = await fetch("/api/push/subscription", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(sub.toJSON()),
  });
  return res.ok ? "on" : "off";
}

export async function disablePush(): Promise<PushState> {
  const sub = await currentSubscription();
  if (sub) {
    await fetch("/api/push/subscription", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  return "off";
}

/** Drops this device's subscription in the browser alone, once the account it was saved under is gone. */
export async function unsubscribeDevice(): Promise<void> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  await (await currentSubscription())?.unsubscribe();
}

/**
 * Mirrors the running timer on the server: schedules the push for `endAt`,
 * or cancels it when the timer is gone. Silent no-op without a subscription
 * or network — the in-app timer is the fallback.
 */
export async function syncRestPush(timer: { endAt: number; href?: string } | null): Promise<void> {
  try {
    const sub = await currentSubscription();
    if (!sub) return;
    await fetch("/api/push/rest", {
      method: timer ? "POST" : "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(
        timer ? { endpoint: sub.endpoint, endAt: timer.endAt, url: timer.href ?? "/workouts" } : { endpoint: sub.endpoint }
      ),
      keepalive: true,
    });
  } catch {
    // Offline: no notification this time.
  }
}
