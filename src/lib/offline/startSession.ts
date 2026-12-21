import { syncNow } from "./sync";
import { startSessionFrom } from "./writes";
import { isEffectivelyOffline } from "./network";

const within = (ms: number, p: Promise<unknown>) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

/**
 * Starts a session from a template on the device (works offline). A
 * template not on the device yet (just created online) is fetched first.
 * `fresh`: pull before copying, for a template edited online a moment ago.
 * Returns the session's id, or null if the template can't be found.
 */
export async function startSession(templateId: string, { fresh = false } = {}): Promise<string | null> {
  if (fresh) await within(3000, syncNow());
  const id = await startSessionFrom(templateId);
  if (id || isEffectivelyOffline()) return id;
  await within(5000, syncNow());
  return startSessionFrom(templateId);
}

/**
 * Opens a session page. Offline or on a slow network, a full page load:
 * the service worker serves the cached page, where a client navigation
 * would wait on the server for the route's data.
 */
export function openSession(id: string, push: (href: string) => void) {
  const href = `/workouts/${encodeURIComponent(id)}/active`;
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  if (isEffectivelyOffline()) window.location.assign(href);
  else push(href);
}
