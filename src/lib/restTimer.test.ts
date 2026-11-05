import { describe, expect, it } from "vitest";
import { adjust, formatRest, formatRestSetting, progress, remainingMs } from "./restTimer";

const t = { endAt: 100_000, duration: 90_000 }; // started at 10 000

describe("rest timer", () => {
  it("recalcule le temps restant depuis l'horloge, jamais négatif", () => {
    expect(remainingMs(t, 10_000)).toBe(90_000);
    expect(remainingMs(t, 99_500)).toBe(500);
    expect(remainingMs(t, 200_000)).toBe(0);
  });

  it("formate en m:ss en arrondissant au-dessus", () => {
    expect(formatRest(90_000)).toBe("1:30");
    expect(formatRest(4_200)).toBe("0:05");
    expect(formatRest(500)).toBe("0:01");
    expect(formatRest(0)).toBe("0:00");
    expect(formatRest(600_000)).toBe("10:00");
  });

  it("suit la progression de 0 à 1", () => {
    expect(progress(t, 10_000)).toBe(0);
    expect(progress(t, 55_000)).toBe(0.5);
    expect(progress(t, 500_000)).toBe(1);
  });

  it("+15 s allonge la fin et la durée totale", () => {
    expect(adjust(t, 15_000, 55_000)).toEqual({ endAt: 115_000, duration: 105_000 });
  });

  it("garde le lien vers la séance quand on ajuste", () => {
    const withHref = { ...t, href: "/workouts/abc/active" };
    expect(adjust(withHref, 15_000, 55_000)?.href).toBe("/workouts/abc/active");
  });

  it("-15 s raccourcit, et arrête le chrono s'il ne reste plus rien", () => {
    expect(adjust(t, -15_000, 55_000)).toEqual({ endAt: 85_000, duration: 75_000 });
    expect(adjust(t, -15_000, 90_000)).toBeNull();
  });

  it("affiche 0 comme désactivé dans les paramètres", () => {
    expect(formatRestSetting(0)).toBe("Désactivé");
    expect(formatRestSetting(90)).toBe("1:30");
  });
});
