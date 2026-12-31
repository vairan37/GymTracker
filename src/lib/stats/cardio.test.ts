import { describe, expect, it } from "vitest";
import { cardioExercises, cardioSessions, cardioTotals, withCardioSessions } from "./cardio";
import type { CardioRow } from "./dataset";
import type { SessionSummary } from "./aggregate";

const row = (over: Partial<CardioRow>): CardioRow => ({
  exerciseId: "run",
  exerciseName: "Run",
  workoutId: "w1",
  workoutName: "Cardio",
  workoutExerciseId: "w1:run",
  setNumber: 1,
  day: new Date("2026-12-01T09:00:00.000Z"),
  createdAt: new Date("2026-12-01T09:10:00.000Z"),
  durationSec: 1200,
  distanceKm: null,
  ...over,
});

const rows = [
  row({ distanceKm: 3 }),
  row({ workoutId: "w2", workoutExerciseId: "w2:run", day: new Date("2026-12-03T09:00:00.000Z"), durationSec: 1500, distanceKm: 4 }),
  row({ exerciseId: "plank", exerciseName: "Plank", workoutId: "w2", workoutExerciseId: "w2:plank", day: new Date("2026-12-03T09:00:00.000Z"), durationSec: 45 }),
  row({ exerciseId: "plank", exerciseName: "Plank", workoutId: "w2", workoutExerciseId: "w2:plank", setNumber: 2, day: new Date("2026-12-03T09:00:00.000Z"), durationSec: 50 }),
];

describe("cardio stats", () => {
  it("adds up each session, oldest first", () => {
    const run = cardioSessions(rows.filter((r) => r.exerciseId === "run"));
    expect(run.map((s) => [s.workoutId, s.durationSec, s.distanceKm])).toEqual([
      ["w1", 1200, 3],
      ["w2", 1500, 4],
    ]);
    const plank = cardioSessions(rows.filter((r) => r.exerciseId === "plank"));
    expect(plank).toMatchObject([{ sets: 2, durationSec: 95, distanceKm: null }]);
  });

  it("totals time, distance and sessions", () => {
    expect(cardioTotals(rows)).toEqual({ sessions: 2, sets: 4, durationSec: 2795, distanceKm: 7 });
    expect(cardioTotals([])).toEqual({ sessions: 0, sets: 0, durationSec: 0, distanceKm: null });
  });

  it("lists exercises, most time first", () => {
    expect(cardioExercises(rows).map((e) => [e.exerciseId, e.sessions, e.durationSec])).toEqual([
      ["run", 2, 2700],
      ["plank", 1, 95],
    ]);
  });

  it("adds cardio-only sessions to the lift ones, newest first", () => {
    const lift: SessionSummary = { workoutId: "w2", name: "Mixte", day: new Date("2026-12-03T09:00:00.000Z"), volume: 1000, sets: 3, muscles: ["pectoraux"] };
    const merged = withCardioSessions([lift], rows);
    expect(merged.map((s) => [s.workoutId, s.sets, s.volume, s.cardioSec])).toEqual([
      ["w2", 3 + 3, 1000, 1595],
      ["w1", 1, 0, 1200],
    ]);
    expect(withCardioSessions([lift], [])).toEqual([{ ...lift, cardioSec: 0, cardioKm: null }]);
  });
});
