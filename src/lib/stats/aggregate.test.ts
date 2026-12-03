import { describe, expect, it } from "vitest";
import {
  countSets,
  currentWeekProgress,
  equipmentGroupSplit,
  exerciseContribution,
  exerciseKeyStats,
  exerciseSessions,
  exerciseSummaries,
  filterRows,
  lastWorkedExerciseId,
  latestDropSetSession,
  progressionModeOf,
  progressionSeries,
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
  latestPrInRange,
  latestSession,
  setsByZoneComparison,
  volumeByBucket,
  volumeByStackByBucket,
  weeklyGoalHistory,
} from "./aggregate";
import { toStatRows } from "./dataset";
import type { UserSetLogRow } from "./core";
import { periodRange, previousRange, timeBuckets } from "./period";
import { dataset, set } from "@/test/statsFixtures";

// Paris wall-clock times (UTC+2 in October before the 25th): the stats
// count days and weeks in Europe/Paris, whatever the machine's zone.
const day = (d: number, m = 10) => `2026-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}T18:00:00+02:00`;
const today = new Date("2026-10-19T20:00:00+02:00"); // Monday 19 Oct is the start of its week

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
    const history = weeklyGoalHistory(sessions, 2, weeks, today);
    expect(history.map((w) => w.reached)).toEqual([false, false, false, true, false, false]);
    expect(history.map((w) => w.inProgress)).toEqual([false, false, false, false, false, true]);
    expect(currentWeekProgress(sessions, 3, today)).toEqual({ sessions: 1, goal: 3, ratio: 1 / 3 });
    expect(currentWeekProgress(sessions, 0, today).ratio).toBe(0);
  });

  it("judges a week the period starts in on all its sessions", () => {
    // Period from Wed 7 Oct: its first week bucket is Mon 5 Oct, which had 2 sessions (5 and 7 Oct).
    const range = { start: new Date("2026-10-07T00:00:00+02:00"), end: today };
    const weeks = timeBuckets(range, "week", null);
    const history = weeklyGoalHistory(sessionSummaries(rows, bw), 2, weeks, today);
    expect(history[0]).toMatchObject({ key: "2026-10-05", sessions: 2, reached: true });
  });

  it("splits sets by equipment category, every category present in a fixed order", () => {
    expect(equipmentGroupSplit(rows)).toEqual([
      { key: "barre", label: "Barre", sets: 5 },
      { key: "halteres", label: "Haltères", sets: 3 },
      { key: "machine", label: "Machine", sets: 0 },
      { key: "poulie", label: "Poulie", sets: 0 },
      { key: "poids-du-corps", label: "Poids du corps", sets: 1 },
      { key: "autres", label: "Autres", sets: 0 },
    ]);
  });

  it("groups sets into sessions by workout, not by calendar day", () => {
    const ds2 = dataset(
      {
        // Two workouts the same day are two sessions.
        a: { day: day(14), exercises: ["bench"] },
        b: { day: day(14), exercises: ["curl"] },
      },
      [
        set({ we: "a:bench", n: 1, w: 60, r: 8 }, "2026-10-14T18:00:00+02:00"),
        // Logged after midnight, still session a (its day is the workout's).
        set({ we: "a:bench", n: 2, w: 60, r: 8 }, "2026-10-15T00:20:00+02:00"),
        set({ we: "b:curl", n: 1, w: 12, r: 10 }),
      ]
    );
    const sessions = sessionSummaries(toStatRows(ds2), bw);
    expect(sessions.map((s) => [s.workoutId, s.sets])).toEqual([
      ["a", 2],
      ["b", 1],
    ]);
    expect(sessions.every((s) => s.day.getTime() === new Date(day(14)).getTime())).toBe(true);
  });

  it("counts the goal per Paris week, a Sunday 23:00 session in its own week", () => {
    const sunday = [{ day: new Date("2026-10-18T23:00:00+02:00") }, { day: new Date("2026-10-13T19:00:00+02:00") }];
    const weeks = timeBuckets(periodRange("30j", today), "week", null);
    const history = weeklyGoalHistory(sunday, 2, weeks, today);
    expect(history.find((w) => w.key === "2026-10-12")).toMatchObject({ sessions: 2, reached: true, inProgress: false });
    expect(history.find((w) => w.key === "2026-10-19")).toMatchObject({ sessions: 0, reached: false, inProgress: true });
    // Monday 00:30 counts in the new week.
    expect(currentWeekProgress([{ day: new Date("2026-10-19T00:30:00+02:00") }], 3, today).sessions).toBe(1);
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

  it("measures frequency and each exercise's contribution", () => {
    const chest = rows.filter((r) => r.muscle === "pectoraux");
    // 3 sessions over a 30-day window.
    expect(sessionsPerWeek(chest, periodRange("30j", today), null)).toBeCloseTo(3 / (30 / 7), 1);
    expect(exerciseContribution(rows.filter((r) => r.muscle === "biceps"), bw)).toEqual([
      { exerciseId: "curl", name: "Curl haltère", sets: 3, share: 1, volume: 12 * 10 + 10 * 10 + 14 * 8 + 12 * 8 + 30 * 8 },
    ]);
  });
});

describe("muscle pages", () => {
  it("compares sets per radar zone with the previous period, cardio left out", () => {
    // 7j = 13 → 19 Oct (w4: curl ×1); the 7 days before = 6 → 12 Oct (w2, w3).
    const cmp = setsByZoneComparison(rows, periodRange("7j", today), previousRange("7j", today));
    expect(cmp.map((z) => z.key)).toEqual(["pecs", "dos", "epaules", "bras", "abdos", "jambes"]);
    expect(cmp.find((z) => z.key === "bras")).toEqual({ key: "bras", label: "Bras", current: 1, previous: 1 });
    expect(cmp.find((z) => z.key === "pecs")).toMatchObject({ current: 0, previous: 3 });
    expect(cmp.find((z) => z.key === "dos")).toMatchObject({ current: 0, previous: 1 });
  });

  it("has no previous values for tout", () => {
    const cmp = setsByZoneComparison(rows, periodRange("tout", today), previousRange("tout", today));
    expect(cmp.every((z) => z.previous === null)).toBe(true);
    expect(cmp.find((z) => z.key === "pecs")?.current).toBe(5);
  });

  it("gives each exercise's share of a muscle's sets", () => {
    const back = toStatRows(
      dataset(
        { w1: { day: day(5), exercises: ["pullup", "row"] } },
        [
          set({ we: "w1:pullup", n: 1, w: null, r: 8 }),
          set({ we: "w1:row", n: 1, w: 60, r: 10 }),
          set({ we: "w1:row", n: 2, w: 60, r: 10 }),
          // A drop set still counts once.
          set({ we: "w1:row", n: 3, w: 60, r: 10, type: "drop" }),
          set({ we: "w1:row", n: 3, w: 45, r: 10, drop: 1 }),
        ]
      )
    ).filter((r) => r.muscle === "dos");
    const shares = exerciseContribution(back, bw);
    expect(shares.map((s) => [s.exerciseId, s.sets, s.share])).toEqual([
      ["row", 3, 0.75],
      ["pullup", 1, 0.25],
    ]);
    expect(shares.reduce((sum, s) => sum + s.share, 0)).toBe(1);
    expect(exerciseContribution([], bw)).toEqual([]);
  });

  it("counts sessions per week for a muscle", () => {
    const chest = rows.filter((r) => r.muscle === "pectoraux");
    // 3 sessions (w1, w2, w3) — two sets in one session count once.
    expect(sessionsPerWeek(chest, periodRange("30j", today), null)).toBeCloseTo((3 * 7) / 30, 5);
    // "tout" spans from the first session to today: 5 → 19 Oct.
    const tout = periodRange("tout", today);
    expect(sessionsPerWeek(chest, tout, new Date(day(5)))).toBeCloseTo(3 / ((tout.end.getTime() - new Date(day(5)).getTime()) / (7 * 86_400_000)), 5);
    expect(sessionsPerWeek([], periodRange("7j", today), null)).toBe(0);
  });

  it("stacks volume in five fixed zones plus Autres", () => {
    const weeks = timeBuckets(periodRange("30j", today), "week", null);
    const stacked = volumeByStackByBucket(rows, weeks, bw);
    expect(Object.keys(stacked[0]).slice(2)).toEqual(["pecs", "dos", "epaules", "bras", "jambes", "autres"]);
    const week5 = stacked.find((w) => w.key === "2026-10-05")!;
    expect(week5.pecs).toBe(60 * 8 + 70 * 5 + 72.5 * 3 + 60 * 8 + 45 * 10);
    expect(week5.dos).toBe(80 * 8);
    expect(week5.bras).toBe(12 * 10 + 10 * 10);
    expect(week5.autres).toBe(0);
  });

  it("lays out the latest session of a muscle, per exercise", () => {
    const chest = rows.filter((r) => r.muscle === "pectoraux");
    const last = latestSession(chest)!;
    expect(last).toMatchObject({ workoutId: "w3", day: new Date(day(12)) });
    expect(last.exercises.map((e) => [e.exerciseId, e.sets.length])).toEqual([["bench", 1]]);
    const w2 = latestSession(chest.filter((r) => r.workoutId !== "w3"))!;
    expect(w2.exercises[0].sets.map((s) => s.steps.length)).toEqual([1, 2]);
    expect(latestSession([])).toBeNull();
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

  it("reads each session in its own mode, PRs judged within a mode", () => {
    const curl = of("curl");
    expect(progressionModeOf(curl)).toBe("bilateral");
    // Unilateral 12 then 14 (a PR), then a first bilateral session: a baseline.
    expect(exerciseSessions(curl, bw).map((s) => [s.mode, s.load, s.isPr])).toEqual([
      ["unilateral", 12, false],
      ["unilateral", 14, true],
      ["bilateral", 30, false],
    ]);
    // Only unilateral sets: the heavier side is followed.
    const uniOnly = curl.filter((r) => r.unilateral);
    expect(progressionModeOf(uniOnly)).toBe("unilateral");
    expect(exerciseSessions(uniOnly, bw).map((s) => [s.load, s.isPr])).toEqual([
      [12, false],
      [14, true],
    ]);
  });

  it("keeps unilateral sessions after an older bilateral one (front raise case)", () => {
    // Sept: both arms at 12 kg; then three sessions side by side.
    const raise = toStatRows(
      dataset(
        {
          a: { day: day(21, 9), exercises: ["curl"] },
          b: { day: day(5), exercises: ["curl"] },
          c: { day: day(12), exercises: ["curl"] },
          d: { day: day(19), exercises: ["curl"] },
        },
        [
          set({ we: "a:curl", n: 1, w: 12, r: 10 }),
          set({ we: "b:curl", n: 1, w: 8, r: 12, right: [8, 12] }),
          set({ we: "c:curl", n: 1, w: 10, r: 10, right: [9, 10] }),
          set({ we: "d:curl", n: 1, w: 9, r: 12, right: [10, 12] }),
        ]
      )
    );
    const sessions = exerciseSessions(raise, bw);
    // Each session in its own mode; PRs judged within a mode, the first of each a baseline.
    expect(sessions.map((s) => [s.mode, s.load, s.isPr])).toEqual([
      ["bilateral", 12, false],
      ["unilateral", 8, false],
      ["unilateral", 10, true],
      ["unilateral", 10, false],
    ]);
    expect(sessions.every((s) => s.oneRepMax != null)).toBe(true);
    expect(repRangeSeries(sessions, "9-14")).toEqual([
      { day: new Date(day(21, 9)), bilateral: 12, left: null, right: null },
      { day: new Date(day(5)), bilateral: null, left: 8, right: 8 },
      { day: new Date(day(12)), bilateral: null, left: 10, right: 9 },
      { day: new Date(day(19)), bilateral: null, left: 9, right: 10 },
    ]);
    expect(progressionSeries(sessions, "load").map((p) => [p.mode, p.value])).toEqual([
      ["bilateral", 12],
      ["unilateral", 8],
      ["unilateral", 10],
      ["unilateral", 10],
    ]);
  });

  it("builds the progression as max load (PRs marked) or Epley 1RM", () => {
    const sessions = exerciseSessions(of("bench"), bw);
    expect(progressionSeries(sessions, "load").map((p) => [p.value, p.isPr, p.reps])).toEqual([
      [70, false, 5],
      [72.5, true, 3],
      [70, false, 6],
    ]);
    // 1RM: best main step per session — w1 max(60×8, 70×5); w2 the drop
    // step (45×10 = 60) is ignored; w3 70×6. No PR marks on this metric.
    const orm = progressionSeries(sessions, "oneRepMax");
    expect(orm.map((p) => p.value)).toEqual([
      expect.closeTo(Math.max(60 * (1 + 8 / 30), 70 * (1 + 5 / 30))),
      expect.closeTo(Math.max(72.5 * 1.1, 60 * (1 + 8 / 30))),
      expect.closeTo(70 * 1.2),
    ]);
    expect(orm.every((p) => !p.isPr && p.reps === null)).toBe(true);
  });

  it("follows the same per-session mode for the 1RM", () => {
    // Every curl session gives a 1RM, in its own mode (better side, then both arms).
    expect(progressionSeries(exerciseSessions(of("curl"), bw), "oneRepMax").map((p) => [p.mode, p.value])).toEqual([
      ["unilateral", expect.closeTo(12 * (1 + 10 / 30))],
      ["unilateral", expect.closeTo(14 * (1 + 8 / 30))],
      ["bilateral", expect.closeTo(30 * (1 + 8 / 30))],
    ]);
    // Unilateral only: the better side's 1RM, even when it isn't the heavier side.
    const uni = toStatRows(
      dataset({ a: { day: day(1), exercises: ["curl"] } }, [set({ we: "a:curl", n: 1, w: 12, r: 12, right: [12.5, 5] })])
    );
    const [point] = progressionSeries(exerciseSessions(uni, bw), "oneRepMax");
    expect(point.value).toBeCloseTo(12 * (1 + 12 / 30)); // left 16.8 beats right 12.5 × 1.17 = 14.6
    expect(progressionSeries(exerciseSessions(uni, bw), "load")[0].value).toBe(12.5); // the load still follows the heavier side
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
    const sessions = exerciseSessions(of("bench"), bw);
    expect(sessions.map((s) => s.day)).toEqual([new Date(day(5)), new Date(day(7)), new Date(day(12))]);
    expect(repRangeSeries(sessions, "2-5").map((s) => s.bilateral)).toEqual([70, 72.5, null]);
    // 6 and 8 reps share the 6-8 range; the drop step (45×10) never counts.
    expect(repRangeSeries(sessions, "6-8").map((s) => s.bilateral)).toEqual([60, 60, 70]);
    expect(repRangeSeries(sessions, "9-14").map((s) => s.bilateral)).toEqual([null, null, null]);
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

describe("dashboard", () => {
  it("finds the latest PR of the period, judged against all history", () => {
    // Bench PR on 7 Oct (72.5 > 70), then curl's left side on 12 Oct (14 >
    // 12, unilateral); curl's bilateral 30 kg on 19 Oct is its first
    // bilateral session: a baseline, not a PR.
    expect(latestPrInRange(rows, periodRange("30j", today), bw)).toEqual({
      exerciseId: "curl",
      name: "Curl haltère",
      weight: 14,
      reps: 8,
      day: new Date(day(12)),
      side: "left",
    });
    // 7 days: no PR in 13 → 19 Oct, even though rows exist.
    expect(latestPrInRange(rows, periodRange("7j", today), bw)).toBeNull();
    expect(latestPrInRange([], periodRange("tout", today), bw)).toBeNull();
  });

  it("never takes a heavier drop step for a PR", () => {
    const ds2 = toStatRows(
      dataset(
        { a: { day: day(1), exercises: ["curl"] }, b: { day: day(8), exercises: ["curl"] } },
        [
          set({ we: "a:curl", n: 1, w: 20, r: 8 }),
          set({ we: "b:curl", n: 1, w: 22, r: 8, type: "drop" }),
          // Heavier than the main step: a logging quirk, never a record.
          set({ we: "b:curl", n: 1, w: 25, r: 8, drop: 1 }),
        ]
      )
    );
    expect(latestPrInRange(ds2, periodRange("tout", today), bw)?.weight).toBe(22);
  });

  it("works on the server's set rows too (home page)", () => {
    // UserSetLogRow: no muscle or clientId.
    const statsOnly = ["muscle", "clientId", "bodyPart"];
    const serverRows = rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !statsOnly.includes(k))) as UserSetLogRow);
    expect(latestPrInRange(serverRows, periodRange("tout", today), bw)).toEqual(latestPrInRange(rows, periodRange("tout", today), bw));
  });

  it("reports the side of a unilateral PR", () => {
    const uni = rows.filter((r) => r.exerciseId === "curl" && r.unilateral);
    expect(latestPrInRange(uni, periodRange("30j", today), bw)).toMatchObject({ weight: 14, side: "left", day: new Date(day(12)) });
  });

  it("picks the last exercise worked, all time, whatever the period", () => {
    expect(lastWorkedExerciseId(rows)).toBe("curl");
    expect(lastWorkedExerciseId(rows.filter((r) => r.exerciseId !== "curl"))).toBe("bench");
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
