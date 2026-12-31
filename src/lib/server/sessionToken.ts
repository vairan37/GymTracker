import type { JWT } from "next-auth/jwt";

/** What a session is checked against. */
export type SessionUser = { email: string; emailVerified: boolean; sessionVersion: number };

/**
 * Checks a session against the database each time it is read:
 * - null (signed out) when the account is gone, or its password was changed
 *   since the session opened;
 * - an account waiting for its email confirmation is let in once it is done,
 *   and follows a corrected address.
 *
 * When the database doesn't answer the session is kept as it is: an outage
 * must not sign everyone out. What can't do without the check does it itself
 * (see changePassword).
 */
export async function checkToken(
  token: JWT,
  findUser: (id: string) => Promise<SessionUser | null>
): Promise<JWT | null> {
  if (typeof token.id !== "string") return token;
  let user: SessionUser | null;
  try {
    user = await findUser(token.id);
  } catch {
    return token;
  }
  if (!user || user.sessionVersion !== sessionVersionOf(token)) return null;
  if (!token.emailPending) return token;
  const { emailPending, ...rest } = token;
  return { ...rest, email: user.email, ...(user.emailVerified ? {} : { emailPending }) };
}

/** Sessions from before the check carry no version: they count as 0, an account's first one. */
export function sessionVersionOf(token: JWT): number {
  return typeof token.sessionVersion === "number" ? token.sessionVersion : 0;
}
