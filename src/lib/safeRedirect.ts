const DEFAULT_PATH = "/workouts";

/**
 * Where to go after signing in, from the `callbackUrl` query parameter.
 *
 * Only a destination on the app's own origin is kept, turned into a path, so
 * a crafted link (`/login?callbackUrl=https://evil.example`) can't send the
 * user to another site once they are signed in. Auth.js puts an absolute URL
 * of the app there, which stays allowed.
 *
 * @param raw - The `callbackUrl` value, if any.
 * @param origin - The app's origin (`window.location.origin`).
 * @returns An internal path, or `/workouts` when the value is missing or foreign.
 */
export function safeCallbackPath(raw: string | null, origin: string): string {
  if (!raw) return DEFAULT_PATH;
  let url: URL;
  try {
    url = new URL(raw, origin);
  } catch {
    return DEFAULT_PATH;
  }
  if (url.origin !== origin) return DEFAULT_PATH;
  return `${url.pathname}${url.search}${url.hash}`;
}
