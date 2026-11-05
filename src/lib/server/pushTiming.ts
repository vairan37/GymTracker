/**
 * VAPID "subject": web-push wants a mailto: or https: URL. A bare e-mail
 * (the natural thing to paste in the env var) gets its mailto: added.
 */
export function vapidSubject(raw: string | undefined): string {
  const value = raw?.trim();
  if (!value) return "mailto:admin@gymtracker.app";
  if (/^(mailto:|https:\/\/)/i.test(value)) return value;
  return value.includes("@") ? `mailto:${value}` : `https://${value}`;
}

/** Seconds until `endAt`, at least 1 (QStash takes whole seconds). */
export function restDelaySeconds(endAt: number, now: number): number {
  return Math.max(1, Math.round((endAt - now) / 1000));
}

/**
 * Public base URL QStash calls back: APP_URL when set, else the URL Vercel
 * gives this deployment (branch URL on previews, so it stays stable).
 */
export function callbackBaseUrl(env: Record<string, string | undefined> = process.env): string | null {
  if (env.APP_URL) return env.APP_URL.replace(/\/$/, "");
  const host =
    env.VERCEL_ENV === "production"
      ? env.VERCEL_PROJECT_PRODUCTION_URL
      : (env.VERCEL_BRANCH_URL ?? env.VERCEL_URL);
  return host ? `https://${host}` : null;
}
