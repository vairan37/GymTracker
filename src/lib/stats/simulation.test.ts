import { describe, expect, it } from "vitest";
import { muscleBalance, sessionMinutes, sessionsPerWeekOf, volumeStatus, weeklyMuscleSets, type SimExercise } from "./simulation";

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
