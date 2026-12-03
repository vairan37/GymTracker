import { userAgent } from "next/server";

/**
 * A phone never shows the desktop tree (`hidden lg:block`): pages skip its
 * data for one. Tablets and unknown agents still get both trees.
 */
export function isPhoneUserAgent(ua: string | null): boolean {
  if (!ua) return false;
  return userAgent({ headers: new Headers({ "user-agent": ua }) }).device.type === "mobile";
}
