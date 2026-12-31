import { describe, expect, it } from "vitest";
import { limitCode, loginError } from "./loginLimit";

describe("loginError", () => {
  it("offers a new password for a blocked address only", () => {
    const address = loginError(limitCode({ by: "address", retryIn: 700 }));
    expect(address).toBe("Trop d'essais. Réessaie dans 12 min, ou choisis un nouveau mot de passe avec «\u00a0Mot de passe oublié\u00a0?\u00a0».");
    const ip = loginError(limitCode({ by: "ip", retryIn: 45 }));
    expect(ip).toBe("Trop d'essais depuis cette connexion internet. Réessaie dans 45 s.");
  });
  it.each([undefined, "", "credentials", "limited-", "limited-x-3", "limited-ip-<b>"])("says no more for %j", (code) => {
    expect(loginError(code)).toBe("Email ou mot de passe incorrect.");
  });
});
