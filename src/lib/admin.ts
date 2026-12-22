/**
 * Admin addresses, from ADMIN_EMAILS (comma-separated). Edge-safe: the proxy
 * uses it through the session token.
 */
function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
}

/**
 * Whether an account's email is an admin address. The match is exact, case
 * included: emails are stored as typed and unique only case-sensitively, so
 * "Admin@x.com" may be another account than "admin@x.com". Signup refuses the
 * other case variants of an admin address (see `isAdminEmailVariant`).
 */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return adminEmails().includes(email);
}

/** Whether an email is an admin address in any case: signup refuses it. */
export function isAdminEmailVariant(email: string): boolean {
  const lower = email.trim().toLowerCase();
  return adminEmails().some((e) => e.toLowerCase() === lower);
}
