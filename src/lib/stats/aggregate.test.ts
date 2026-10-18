import { describe, expect, it } from "vitest";
import {
  countSets,
  currentWeekProgress,
  equipmentSplit,
  exerciseContribution,
  exerciseKeyStats,
  exerciseSessions,
  exerciseSummaries,
  filterRows,
  lastWorkedExerciseId,
  latestDropSetSession,
  progressionModeOf,
  repRangeSeries,
  sessionSummaries,
  sessionsByBucket,
  sessionsPerWeek,
  setsByMuscle,
  setsByZone,
  sideComparison,
  sortExercises,
  totalVolume,
  usesDropSets,
  usesUnilateral,
  volumeByBucket,
  volumeByMuscleByBucket,
  weeklyGoalHistory,
} from "./aggregate";
import { toStatRows } from "./dataset";
import { periodRange, timeBuckets } from "./period";
import { dataset, set } from "@/test/statsFixtures";

// Local-time days, so week boundaries don't depend on the machine's zone.
const day = (d: number, m = 10) => `2026-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}T18:00:00`;
const today = new Date(2026, 9, 19, 20, 0); // Monday 19 Oct is the start of its week

/**
 * w1 (Mon 5 Oct):  bench 60×8, 70×5 ; curl unilateral G12×10 / D10×10
 * w2 (Wed 7 Oct):  bench 72.5×3 then a drop set 60×8 → 45×10 ; pull-ups at body weight ×8
 * w3 (Mon 12 Oct): bench 70×6 ; curl unilateral G14×8 / D12×8
 * w4 (Mon 19 Oct): curl bilateral 30×8
 */
const ds = dataset(
  {
    w1: { day: day(5), exercises: ["bench", "curl"] },
    w2: { day: day(7), exercises: ["bench", "pullup"] },
    w3: { day: day(12), exercises: ["bench", "curl"] },
    w4: { day: day(19), exercises: ["curl"] },
  },
  [
    set({ we: "w1:bench", n: 1, w: 60, r: 8 }),
    set({ we: "w1:bench", n: 2, w: 70, r: 5 }),
    set({ we: "w1:curl", n: 1, w: 12, r: 10, right: [10, 10] }),
    set({ we: "w2:bench", n: 1, w: 72.5, r: 3 }),
    set({ we: "w2:bench", n: 2, w: 60, r: 8, type: "drop" }),
    set({ we: "w2:bench", n: 2, w: 45, r: 10, drop: 1 }),
    set({ we: "w2:pullup", n: 1, w: null, r: 8 }),
    set({ we: "w3:bench", n: 1, w: 70, r: 6 }),
    set({ we: "w3:curl", n: 1, w: 14, r: 8, right: [12, 8] }),
    set({ we: "w4:curl", n: 1, w: 30, r: 8 }),
  ],
  { bodyWeightKg: 80 }
);
const rows = toStatRows(ds);
const bw = 80;
const of = (exerciseId: string) => rows.filter((r) => r.exerciseId === exerciseId);

describe("volume and sets", () => {
  it("volume adds every drop step and both sides; body weight stands in for an unloaded pull-up", () => {
    const expected =
      60 * 8 + 70 * 5 + (12 * 10 + 10 * 10) + 72.5 * 3 + 60 * 8 + 45 * 10 + 80 * 8 + 70 * 6 + (14 * 8 + 12 * 8) + 30 * 8;
    expect(totalVolume(rows, bw)).toBe(expected);
    // Without a body weight the pull-up moves nothing.
    expect(totalVolume(of("pullup"), null)).toBe(0);
  });

  it("counts a drop set and a unilateral set once each", () => {
    expect(countSets(rows)).toBe(9);
  });

  it("filters by period", () => {
    // 7j = 13 → 19 Oct: Monday 12 is out.
    expect(filterRows(rows, periodRange("7j", today)).map((r) => r.workoutId)).toEqual(["w4"]);
    expect(filterRows(rows, periodRange("30j", today))).toHaveLength(rows.length);
  });
});

describe("sessions", () => {
  it("summarizes each session, newest first, muscles by sets", () => {
    const sessions = sessionSummaries(rows, bw);
    expect(sessions.map((s) => s.workoutId)).toEqual(["w4", "w3", "w2", "w1"]);
    expect(sessions[2]).toMatchObject({ sets: 3, muscles: ["pectoraux", "dos"], volume: 72.5 * 3 + 60 * 8 + 45 * 10 + 80 * 8 });
  });

  it("buckets volume and sessions per week, keeping empty weeks", () => {
    const weeks = timeBuckets(periodRange("30j", today), "week", null);
    const volume = volumeByBucket(rows, weeks, bw);
    expect(volume.map((v) => v.key)).toEqual(["2026-09-14", "2026-09-21", "2026-09-28", "2026-10-05", "2026-10-12", "2026-10-19"]);
    expect(volume[2].value).toBe(0);
    expect(volume[5].value).toBe(30 * 8);
    expect(sessionsByBucket(sessionSummaries(rows, bw), weeks).map((v) => v.value)).toEqual([0, 0, 0, 2, 1, 1]);
  });

  it("tracks the weekly goal", () => {
    const sessions = sessionSummaries(rows, bw);
    const weeks = timeBuckets(periodRange("30j", today), "week", null);
    const history = weeklyGoalHistory(sessions, 2, weeks);
    expect(history.map((w) => w.reached)).toEqual([false, false, false, true, false, false]);
    expect(currentWeekProgress(sessions, 3, today)).toEqual({ sessions: 1, goal: 3, ratio: 1 / 3 });
    expect(currentWeekProgress(sessions, 0, today).ratio).toBe(0);
  });

  it("splits sets by equipment", () => {
    expect(equipmentSplit(rows)).toEqual([
      { equipment: "barbell", sets: 5 },
      { equipment: "dumbbell", sets: 3 },
      { equipment: "body weight", sets: 1 },
    ]);
  });
});

describe("muscles", () => {
  it("counts sets per group, every group present", () => {
    const byMuscle = setsByMuscle(rows);
    expect(byMuscle.find((m) => m.slug === "pectoraux")?.sets).toBe(5);
    expect(byMuscle.find((m) => m.slug === "biceps")?.sets).toBe(3);
    expect(byMuscle.find((m) => m.slug === "dos")?.sets).toBe(1);
    expect(byMuscle.find((m) => m.slug === "mollets")?.sets).toBe(0);
    expect(setsByZone(rows).find((z) => z.key === "bras")?.sets).toBe(3);
  });

  it("stacks volume per muscle and bucket", () => {
    const weeks = timeBuckets(periodRange("7j", today), "week", null);
    const stacked = volumeByMuscleByBucket(rows, weeks, bw);
    expect(stacked[0].pectoraux).toBe(70 * 6);
    expect(stacked[0].biceps).toBe(14 * 8 + 12 * 8);
    expect(stacked[1].biceps).toBe(30 * 8);
  });

  it("measures frequency and each exercise's contribution", () => {
    const chest = rows.filter((r) => r.muscle === "pectoraux");
    // 3 sessions over a 30-day window.
    expect(sessionsPerWeek(chest, periodRange("30j", today), null)).toBeCloseTo(3 / (30 / 7), 1);
    expect(exerciseContribution(rows.filter((r) => r.muscle === "biceps"), bw)).toEqual([
      { exerciseId: "curl", name: "Curl haltère", sets: 3, volume: 12 * 10 + 10 * 10 + 14 * 8 + 12 * 8 + 30 * 8 },
    ]);
  });
});

describe("one exercise", () => {
  it("follows the max load per session; PRs beat every earlier session, the first is a baseline", () => {
    const sessions = exerciseSessions(of("bench"), bw);
    expect(sessions.map((s) => [s.load, s.loadReps, s.isPr])).toEqual([
      [70, 5, false],
      [72.5, 3, true],
      [70, 6, false],
    ]);
    // The drop step at 45 kg is volume only.
    expect(sessions[1].volume).toBe(72.5 * 3 + 60 * 8 + 45 * 10);
    expect(sessions[1].sets).toBe(2);
  });

  it("follows bilateral sets when an exercise has any, never mixing sides in", () => {
    const curl = of("curl");
    expect(progressionModeOf(curl)).toBe("bilateral");
    expect(exerciseSessions(curl, bw).map((s) => s.load)).toEqual([null, null, 30]);
    // Only unilateral sets: the heavier side is followed.
    const uniOnly = curl.filter((r) => r.unilateral);
    expect(progressionModeOf(uniOnly)).toBe("unilateral");
    expect(exerciseSessions(uniOnly, bw).map((s) => [s.load, s.isPr])).toEqual([
      [12, false],
      [14, true],
    ]);
  });

  it("gives PR, Epley 1RM and session count", () => {
    expect(exerciseKeyStats(of("bench"), bw)).toEqual({
      pr: { weight: 72.5, day: new Date(day(7)), side: "both" },
      oneRepMax: expect.closeTo(Math.max(60 * (1 + 8 / 30), 70 * (1 + 5 / 30), 72.5 * 1.1, 60 * (1 + 8 / 30), 70 * 1.2)),
      sessions: 3,
    });
    expect(exerciseKeyStats(of("curl").filter((r) => r.unilateral), bw).pr).toMatchObject({ weight: 14, side: "left" });
    expect(exerciseKeyStats([], bw)).toEqual({ pr: null, oneRepMax: null, sessions: 0 });
  });

  it("gives the best weight of a rep range per session", () => {
    expect(repRangeSeries(exerciseSessions(of("bench"), bw), "4-6").map((s) => s.bilateral)).toEqual([70, null, 70]);
  });

  it("compares sides on unilateral sessions only", () => {
    expect(sideComparison(exerciseSessions(of("curl"), bw))).toEqual([
      { day: new Date(day(5)), left: 12, right: 10 },
      { day: new Date(day(12)), left: 14, right: 12 },
    ]);
  });

  it("detects drop sets and unilateral sets", () => {
    expect(usesDropSets(of("bench"))).toBe(true);
    expect(usesDropSets(of("curl"))).toBe(false);
    expect(usesUnilateral(of("curl"))).toBe(true);
    expect(usesUnilateral(of("bench"))).toBe(false);
  });

  it("lays out the latest drop-set session step by step", () => {
    expect(latestDropSetSession(of("bench"), bw)).toEqual({
      workoutId: "w2",
      day: new Date(day(7)),
      sets: [
        { setNumber: 1, steps: [{ dropIndex: 0, weight: 72.5, reps: 3, weightRight: null, repsRight: null }] },
        {
          setNumber: 2,
          steps: [
            { dropIndex: 0, weight: 60, reps: 8, weightRight: null, repsRight: null },
            { dropIndex: 1, weight: 45, reps: 10, weightRight: null, repsRight: null },
          ],
        },
      ],
    });
    expect(latestDropSetSession(of("curl"), bw)).toBeNull();
  });
});

describe("exercise list", () => {
  const list = exerciseSummaries(rows, bw);

  it("summarizes each exercise", () => {
    expect(list.find((e) => e.exerciseId === "bench")).toMatchObject({
      muscle: "pectoraux",
      sessions: 3,
      lastLoad: 70,
      trend: [70, 72.5, 70],
      progression: 0,
    });
    expect(list.find((e) => e.exerciseId === "pullup")).toMatchObject({ lastLoad: 80, trend: [80], progression: null });
  });

  it("sorts by recency, frequency and progression", () => {
    expect(sortExercises(list, "recent").map((e) => e.exerciseId)).toEqual(["curl", "bench", "pullup"]);
    expect(sortExercises(list, "frequent").map((e) => e.exerciseId)).toEqual(["curl", "bench", "pullup"]);
    // curl (bilateral mode) has a single load: no progression yet, so it sorts with pull-ups, after bench.
    expect(sortExercises(list, "progression").map((e) => e.exerciseId)).toEqual(["bench", "curl", "pullup"]);
  });

  it("finds the last exercise worked", () => {
    expect(lastWorkedExerciseId(rows)).toBe("curl");
    expect(lastWorkedExerciseId([])).toBeNull();
  });
});
