import { describe, expect, it } from "vitest";
import { recordSetNumber } from "./records";
import type { UserSetLogRow } from "./core";

const DAY = new Date("2026-12-22T10:00:00Z");
const row = (setNumber: number, weight: number, reps: number, extra: Partial<UserSetLogRow> = {}): UserSetLogRow => ({
  workoutExerciseId: "we",
  setNumber,
  setType: "normal",
  dropIndex: 0,
  unilateral: false,
  repsRight: null,
  weightRight: null,
  exerciseId: "0025",
  exerciseName: "bench press",
  target: "pectorals",
  equipment: "barbell",
  weight,
  reps,
  createdAt: DAY,
  workoutId: "today",
  workoutName: "",
  day: DAY,
  ...extra,
});
const history = (...loads: (number | null)[]) => loads.map((load) => ({ load, oneRepMax: null }));

describe("série record en séance", () => {
  it("rien la première fois : pas d'ancien record à battre", () => {
    expect(recordSetNumber([], [row(1, 100, 5)], null)).toBeNull();
    expect(recordSetNumber(history(null), [row(1, 100, 5)], null)).toBeNull();
  });

  it("rien tant que la charge ne dépasse pas l'ancien record", () => {
    expect(recordSetNumber(history(80, 100), [row(1, 90, 8), row(2, 100, 5)], null)).toBeNull();
  });

  it("marque la série qui dépasse l'ancien record", () => {
    expect(recordSetNumber(history(80, 100), [row(1, 90, 8), row(2, 102.5, 3)], null)).toBe(2);
  });

  it("une seule série par exo : la première qui atteint la charge max du jour", () => {
    const today = [row(1, 102.5, 3), row(2, 105, 2), row(3, 105, 1), row(4, 90, 8)];
    expect(recordSetNumber(history(100), today, null)).toBe(2);
  });

  it("ignore les paliers d'une série dégressive, comme le PR affiché", () => {
    const today = [row(1, 110, 3, { setType: "drop" }), row(1, 80, 6, { setType: "drop", dropIndex: 1 })];
    expect(recordSetNumber(history(100), today, null)).toBe(1);
  });

  it("aucune série enregistrée : rien", () => {
    expect(recordSetNumber(history(100), [], null)).toBeNull();
  });
});
