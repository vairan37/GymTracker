import { createHash, createHmac, randomBytes } from "node:crypto";

/** What the emailed links and the limits on sending them share. */

/** A link's secret. Only its hash is stored. */
export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/**
 * Hides an address or an IP while still telling two of them apart. With the
 * app's secret: there are few enough IPs to try them all against a plain hash.
 */
export function keyedHash(value: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is missing");
  return createHmac("sha256", secret).update(value).digest("hex");
}

/** How an address is recorded with the tries and the requests made for it. */
export const addressKey = (email: string) => keyedHash(`email:${email.trim().toLowerCase()}`);

/** An IPv6 user owns a whole /64: the address is cut to it, else each one would count apart. */
function ipKey(address: string): string {
  // An IPv4 written as IPv6 is that IPv4.
  const ip = address.toLowerCase().replace(/^::ffff:(?=\d+\.)/, "");
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const missing = ip.includes("::") ? 8 - left.length - right.length : 0;
  return [...left, ...Array<string>(Math.max(0, missing)).fill("0"), ...right]
    .slice(0, 4)
    .map((part) => part.replace(/^0+(?=.)/, ""))
    .join(":");
}

/**
 * The caller's IP, hashed with the app's secret, or null when unknown (on a
 * computer). Vercel sets these headers itself, over anything the client
 * sends; the first one even with another proxy in front.
 */
export function ipHashOf(headers: Headers): string | null {
  const ip = (headers.get("x-vercel-forwarded-for") ?? headers.get("x-forwarded-for"))?.split(",")[0].trim();
  return ip ? keyedHash(`ip:${ipKey(ip)}`) : null;
}
