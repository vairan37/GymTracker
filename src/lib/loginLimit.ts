import { formatWait } from "./formatWait";

/** Too many wrong passwords: for one address, or from one internet connection. */
export type LoginLimit = { by: "address" | "ip"; retryIn: number };

/** Auth.js lets a refused sign-in tell the page a code, and nothing else. */
export const limitCode = ({ by, retryIn }: LoginLimit) => `limited-${by}-${retryIn}`;

/** What the login page says of a refused sign-in. */
export function loginError(code: string | undefined): string {
  const [, by, seconds] = /^limited-(address|ip)-(\d+)$/.exec(code ?? "") ?? [];
  if (!by) return "Email ou mot de passe incorrect.";
  const wait = formatWait(Number(seconds));
  // A new password frees the address, not the connection: only offered there.
  return by === "ip"
    ? `Trop d'essais depuis cette connexion internet. Réessaie dans ${wait}.`
    : `Trop d'essais. Réessaie dans ${wait}, ou choisis un nouveau mot de passe avec «\u00a0Mot de passe oublié\u00a0?\u00a0».`;
}
