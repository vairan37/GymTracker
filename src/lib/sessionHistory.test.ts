import { describe, expect, it } from "vitest";
import { sessionHistory, type HistorySource } from "./sessionHistory";

const set = (workoutExerciseId: string, setNumber: number, weight: number, createdAt: string, dropIndex = 0) => ({
  workoutExerciseId,
  setNumber,
  setType: dropIndex > 0 ? "drop" : "normal",
  dropIndex,
  unilateral: false,
  reps: 8,
  weight,
  repsRight: null,
  weightRight: null,
  createdAt,
});

const src: HistorySource = {
  workouts: [
    { id: "w1", name: "Push", date: "2026-11-01T10:00:00.000Z", createdAt: "2026-11-01T10:00:00.000Z" },
    { id: "w2", name: "Push", date: "2026-11-08T10:00:00.000Z", createdAt: "2026-11-08T10:00:00.000Z" },
    { id: "now", name: "Push", date: "2026-11-15T10:00:00.000Z", createdAt: "2026-11-15T10:00:00.000Z" },
  ],
  workoutExercises: [
    { id: "a", workoutId: "w1", exerciseId: "bench" },
    { id: "b", workoutId: "w2", exerciseId: "bench" },
    { id: "c", workoutId: "now", exerciseId: "bench" },
  ],
  exercises: [{ id: "bench", name: "Bench", target: "pectorals", equipment: "barbell" }],
  sets: [
    set("a", 1, 60, "2026-11-01T10:05:00.000Z"),
    set("b", 2, 72, "2026-11-08T10:10:00.000Z"),
    set("b", 1, 70, "2026-11-08T10:05:00.000Z"),
    set("b", 1, 50, "2026-11-08T10:05:30.000Z", 1),
    set("c", 1, 100, "2026-11-15T10:05:00.000Z"),
  ],
};

describe("sessionHistory", () => {
  it("takes the latest other session's sets, in order, drop steps grouped", () => {
    const h = sessionHistory(src, "now", ["bench"], null).get("bench")!;
    expect(h.lastTime.map((s) => [s.setNumber, s.steps.map((st) => st.weight)])).toEqual([
      [1, [70, 50]],
      [2, [72]],
    ]);
  });

  it("leaves the running session out of the lift history, oldest first", () => {
    const h = sessionHistory(src, "now", ["bench"], null).get("bench")!;
    expect(h.liftHistory).toHaveLength(2);
    expect(h.liftHistory[0].load).toBe(60);
  });

  it("gives empty history to a never-done exercise", () => {
    expect(sessionHistory(src, "now", ["squat"], null).get("squat")).toEqual({ lastTime: [], liftHistory: [] });
  });
});

describe("sessionHistory with duration sets", () => {
  const cardioSrc: HistorySource = {
    ...src,
    sets: [
      ...src.sets,
      { ...set("b", 3, 0, "2026-11-08T10:20:00.000Z"), reps: null, weight: null, durationSec: 600, distanceKm: 2 },
    ],
  };

  it("shows their time in last time, and leaves them out of the lift history", () => {
    const h = sessionHistory(cardioSrc, "now", ["bench"], null).get("bench")!;
    expect(h.lastTime[2]).toMatchObject({ setNumber: 3, durationSec: 600, distanceKm: 2 });
    expect(h.liftHistory).toEqual(sessionHistory(src, "now", ["bench"], null).get("bench")!.liftHistory);
  });
});
