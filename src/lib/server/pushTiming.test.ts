import { describe, expect, it } from "vitest";
import { callbackBaseUrl, restDelaySeconds, vapidSubject } from "./pushTiming";

describe("push timing", () => {
  it("délai en secondes entières, au moins 1", () => {
    expect(restDelaySeconds(91_000, 1_000)).toBe(90);
    expect(restDelaySeconds(1_400, 1_000)).toBe(1);
    expect(restDelaySeconds(0, 5_000)).toBe(1);
  });

  it("URL de rappel : APP_URL d'abord, sinon celle de Vercel", () => {
    expect(callbackBaseUrl({ APP_URL: "https://gym.example/" })).toBe("https://gym.example");
    expect(callbackBaseUrl({ VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "gym.vercel.app" })).toBe(
      "https://gym.vercel.app"
    );
    expect(callbackBaseUrl({ VERCEL_ENV: "preview", VERCEL_BRANCH_URL: "gym-git-dev.vercel.app", VERCEL_URL: "x.vercel.app" })).toBe(
      "https://gym-git-dev.vercel.app"
    );
    expect(callbackBaseUrl({})).toBeNull();
  });

  it("sujet VAPID : ajoute mailto: à une adresse seule", () => {
    expect(vapidSubject("moi@example.com")).toBe("mailto:moi@example.com");
    expect(vapidSubject(" mailto:moi@example.com ")).toBe("mailto:moi@example.com");
    expect(vapidSubject("https://gym.example")).toBe("https://gym.example");
    expect(vapidSubject(undefined)).toBe("mailto:admin@gymtracker.app");
  });
});
