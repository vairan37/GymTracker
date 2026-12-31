import { describe, expect, it } from "vitest";
import { balanceAdvice, muscleBalance, sessionMinutes, sessionsPerWeekOf, templateSummary, volumeStatus, weeklyMinutes, weeklyMuscleSets, type SimExercise } from "./simulation";

const ex = (over: Partial<SimExercise>): SimExercise => ({
  target: "pectorals",
  bodyPart: "chest",
  secondaryMuscles: [],
  plannedSets: 3,
  plannedSetType: "normal",
  dropSteps: 3,
  dropScope: "last",
  ...over,
});

const push = {
  id: "push",
  name: "Push",
  exercises: [
    ex({ target: "pectorals", secondaryMuscles: ["triceps", "shoulders"], plannedSets: 4 }),
    ex({ target: "delts", bodyPart: "shoulders", secondaryMuscles: ["Triceps", "delts"], plannedSets: 3 }),
  ],
};
const pull = { id: "pull", name: "Pull", exercises: [ex({ target: "lats", bodyPart: "back", secondaryMuscles: ["biceps"], plannedSets: 4 })] };

const setsOf = (v: ReturnType<typeof weeklyMuscleSets>, slug: string) => v.find((m) => m.slug === slug)!.sets;

describe("simulation de la semaine", () => {
  it("compte le muscle principal en entier, les secondaires à moitié, × le nombre de fois", () => {
    const v = weeklyMuscleSets([push, pull], { push: 2, pull: 1 });
    expect(setsOf(v, "pectoraux")).toBe(8);
    // 3×2 en principal + 4×2×0,5 en secondaire du développé
    expect(setsOf(v, "epaules")).toBe(10);
    // secondaire des deux exos (casse ignorée) : (4 + 3) × 2 × 0,5
    expect(setsOf(v, "triceps")).toBe(7);
    expect(setsOf(v, "dos")).toBe(4);
    expect(setsOf(v, "biceps")).toBe(2);
    expect(setsOf(v, "quadriceps")).toBe(0);
  });

  it("ignore un template à 0 fois", () => {
    expect(setsOf(weeklyMuscleSets([push, pull], { push: 0, pull: 1 }), "pectoraux")).toBe(0);
  });

  it("classe le volume hebdo : < 10 insuffisant, 10-20 bon, > 20 beaucoup", () => {
    expect(volumeStatus(9.5)).toBe("low");
    expect(volumeStatus(10)).toBe("ok");
    expect(volumeStatus(20)).toBe("ok");
    expect(volumeStatus(21)).toBe("high");
  });

  it("équilibre : alerte au-delà de 1,5 pour 1, paire vide ignorée", () => {
    const b = muscleBalance(weeklyMuscleSets([push, pull], { push: 2, pull: 1 }));
    const pushPull = b.find((x) => x.left.label === "Poussée")!;
    expect(pushPull.left.sets).toBe(18);
    expect(pushPull.right.sets).toBe(4);
    expect(pushPull.ok).toBe(false);
    expect(b.find((x) => x.left.label === "Quadriceps")).toBeUndefined();
    expect(b.find((x) => x.left.label === "Biceps")!.ratio).toBe(3.5);
  });

  it("durée : effort + repos entre séries + paliers dégressifs, arrondie à 5 min", () => {
    // 7 séries : 7 × 40 s + 6 × 90 s = 820 s ≈ 15 min
    expect(sessionMinutes(push, 90)).toBe(15);
    const drop = { id: "d", name: "D", exercises: [ex({ plannedSets: 3, plannedSetType: "drop", dropSteps: 3, dropScope: "all" })] };
    // 3 × 40 + 6 paliers × 20 + 2 × 120 = 480 s → 10 min
    expect(sessionMinutes(drop, 120)).toBe(10);
    expect(sessionMinutes({ id: "e", name: "E", exercises: [] }, 90)).toBe(0);
  });

  it("compte les séances de la semaine", () => {
    expect(sessionsPerWeekOf({ push: 2, pull: 1, legs: 0 })).toBe(3);
  });
});

describe("templateSummary — the editor's « Résumé »", () => {
  it("counts sets and exercises, muscles sorted without zeros", () => {
    const t = { id: "t", name: "Push", exercises: [
      ex({ plannedSets: 4, secondaryMuscles: ["triceps"] }),
      ex({ target: "triceps", bodyPart: "upper arms", plannedSets: 3 }),
    ] };
    const s = templateSummary(t, 90);
    expect(s).toMatchObject({ sets: 7, exercises: 2, minutes: sessionMinutes(t, 90) });
    expect(s.muscles.map((m) => [m.slug, m.sets])).toEqual([["triceps", 5], ["pectoraux", 4]]);
  });
  it("an empty template has no muscle and no time", () => {
    expect(templateSummary({ id: "t", name: "Vide", exercises: [] }, 90)).toEqual({ minutes: 0, sets: 0, exercises: 0, muscles: [] });
  });
});

describe("weeklyMinutes — the simulation's « Temps »", () => {
  it("sums each session's minutes times its weekly count", () => {
    const a = { id: "a", name: "A", exercises: [ex({})] };
    const b = { id: "b", name: "B", exercises: [ex({ plannedSets: 5 })] };
    expect(weeklyMinutes([a, b], { a: 2, b: 0 }, 90)).toBe(2 * sessionMinutes(a, 90));
    expect(weeklyMinutes([a, b], { a: 1, b: 1 }, 90)).toBe(sessionMinutes(a, 90) + sessionMinutes(b, 90));
  });
});

describe("balanceAdvice", () => {
  const pair = (l: number, r: number) =>
    muscleBalance([
      { slug: "pectoraux", label: "Pectoraux", sets: l },
      { slug: "dos", label: "Dos", sets: r },
    ])[0];

  it("names the weak side as the one to work on, never a bare « plus de »", () => {
    expect(balanceAdvice(pair(10, 3))).toBe("Tirage à renforcer");
    expect(balanceAdvice(pair(2, 9))).toBe("Poussée à renforcer");
  });

  it("says balanced when it is", () => {
    expect(balanceAdvice(pair(8, 7))).toBe("Équilibré");
  });
});

describe("sessionMinutes with duration exercises", () => {
  it("counts the planned time of each duration set", () => {
    const cardio = { id: "c", name: "Cardio", exercises: [ex({ plannedSets: 1, trackMode: "duration", plannedDurationSec: 1200 })] };
    expect(sessionMinutes(cardio, 90)).toBe(20);
    const plank = { id: "p", name: "Gainage", exercises: [ex({ plannedSets: 3, trackMode: "duration", plannedDurationSec: 60 })] };
    // 3 × 60 s + 2 × 90 s rest = 6 min → 5
    expect(sessionMinutes(plank, 90)).toBe(5);
  });

  it("estimates a distance set at 6 min per km", () => {
    const run = { id: "r", name: "Course", exercises: [ex({ plannedSets: 1, trackMode: "distance", plannedDistanceKm: 5 })] };
    expect(sessionMinutes(run, 90)).toBe(30);
  });
});
