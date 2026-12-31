import { createHash, createHmac, randomBytes } from "node:crypto";

/** What the emailed links and the limits on sending them share. */

/** A link's secret. Only its hash is stored. */
export const newToken = () => randomBytes(32).toString("base64url");
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Hides an address or an IP while still telling two of them apart. */
export const keyedHash = (value: string) =>
  createHmac("sha256", process.env.AUTH_SECRET ?? "").update(value).digest("hex");

/** An IPv6 user owns a whole /64: the address is cut to it, else each one would count apart. */
function ipKey(ip: string): string {
  if (!ip.includes(":") || ip.startsWith("::ffff:")) return ip;
  const [head, tail] = ip.toLowerCase().split("::");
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
 * computer). Vercel sets the header itself, over anything the client sends.
 */
export function ipHashOf(headers: Headers): string | null {
  const ip = headers.get("x-forwarded-for")?.split(",")[0].trim();
  return ip ? keyedHash(`ip:${ipKey(ip)}`) : null;
}
