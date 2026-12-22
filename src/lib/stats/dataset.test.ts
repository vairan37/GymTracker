import { describe, expect, it } from "vitest";
import { buildStatsDataset, toCardioRows, toStatRows } from "./dataset";
import { dataset, set } from "@/test/statsFixtures";

const ds = dataset(
  {
    w1: { day: "2026-10-01T09:00:00.000Z", exercises: ["bench"] },
    w2: { day: "2026-10-08T09:00:00.000Z", exercises: ["curl"] },
  },
  [set({ we: "w2:curl", n: 1, w: 12, r: 10 }), set({ we: "w1:bench", n: 1, w: 60, r: 8 })]
);

describe("toStatRows", () => {
  it("joins exercise, session and muscle group, oldest first", () => {
    const rows = toStatRows(ds);
    expect(rows.map((r) => r.exerciseId)).toEqual(["bench", "curl"]);
    expect(rows[0]).toMatchObject({ workoutId: "w1", workoutName: "Séance w1", muscle: "pectoraux", equipment: "barbell" });
    expect(rows[0].day).toEqual(new Date("2026-10-01T09:00:00.000Z"));
  });

  it("drops a set whose workout exercise is unknown", () => {
    const rows = toStatRows({ ...ds, sets: [...ds.sets, set({ we: "ghost", n: 1, w: 1, r: 1 })] });
    expect(rows).toHaveLength(2);
  });
});

describe("buildStatsDataset", () => {
  const ex = { id: "bench", name: "Bench", target: "pectorals", bodyPart: "chest", equipment: "barbell", image: "" };
  const s = (clientId: string, workoutExerciseId: string, createdAt: string) => ({
    clientId,
    workoutExerciseId,
    setNumber: 1,
    setType: "normal",
    dropIndex: 0,
    unilateral: false,
    reps: 8,
    weight: 60,
    repsRight: null,
    weightRight: null,
    createdAt,
  });

  it("keeps sessions only, dated by their date or creation, sets oldest first", () => {
    const built = buildStatsDataset(
      "u1",
      { weeklyGoal: 4, bodyWeightKg: null, units: "kg" },
      {
        workouts: [
          { id: "t", name: "Push", date: null, createdAt: "2026-10-01T09:00:00.000Z", isTemplate: true },
          { id: "w", name: "Push", date: null, createdAt: "2026-10-02T09:00:00.000Z", isTemplate: false },
        ],
        workoutExercises: [
          { id: "twe", workoutId: "t", exerciseId: "bench" },
          { id: "we", workoutId: "w", exerciseId: "bench" },
        ],
        exercises: [ex],
        sets: [s("b", "we", "2026-10-02T09:10:00.000Z"), s("a", "we", "2026-10-02T09:05:00.000Z"), s("x", "twe", "2026-10-01T09:05:00.000Z")],
      },
      "2026-10-03T00:00:00.000Z"
    );
    expect(Object.keys(built.sessions)).toEqual(["w"]);
    expect(built.sessions.w.day).toBe("2026-10-02T09:00:00.000Z");
    expect(built.sets.map((x) => x.clientId)).toEqual(["a", "b"]);
    expect(toStatRows(built)).toHaveLength(2);
  });
});

describe("duration sets", () => {
  const withCardio = {
    ...ds,
    sets: [...ds.sets, { ...set({ we: "w1:bench", n: 2, w: 0, r: 0 }), reps: null, weight: null, durationSec: 1200, distanceKm: 3.2 }],
  };

  it("are left out of the reps × weight rows", () => {
    expect(toStatRows(withCardio)).toEqual(toStatRows(ds));
  });

  it("make the cardio rows, joined the same way", () => {
    const cardio = toCardioRows(withCardio);
    expect(cardio).toHaveLength(1);
    expect(cardio[0]).toMatchObject({ exerciseId: "bench", workoutId: "w1", durationSec: 1200, distanceKm: 3.2, setNumber: 2 });
    expect(toCardioRows(ds)).toEqual([]);
  });

  it("keep their duration and distance through buildStatsDataset", () => {
    const built = buildStatsDataset(
      "u1",
      { weeklyGoal: 4, bodyWeightKg: null, units: "kg" },
      {
        workouts: [{ id: "w", name: "Cardio", date: null, createdAt: "2026-10-02T09:00:00.000Z", isTemplate: false }],
        workoutExercises: [{ id: "we", workoutId: "w", exerciseId: "run" }],
        exercises: [{ id: "run", name: "Run", target: "cardiovascular system", bodyPart: "cardio", equipment: "body weight", image: "" }],
        sets: [
          {
            clientId: "c",
            workoutExerciseId: "we",
            setNumber: 1,
            setType: "normal",
            dropIndex: 0,
            unilateral: false,
            reps: null,
            weight: null,
            repsRight: null,
            weightRight: null,
            durationSec: 900,
            distanceKm: null,
            createdAt: "2026-10-02T09:05:00.000Z",
          },
        ],
      },
      "2026-10-03T00:00:00.000Z"
    );
    expect(built.sets[0]).toMatchObject({ durationSec: 900, distanceKm: null });
    expect(toStatRows(built)).toEqual([]);
    expect(toCardioRows(built)).toHaveLength(1);
  });
});
