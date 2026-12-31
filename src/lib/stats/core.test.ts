import { describe, expect, it } from "vitest";
import { REP_RANGES, repRangeOf, summarizeSets, computeStreakWeeks, bestStreakWeeks, activeWeeks, loggedSessionDays } from "./core";

const r = (setNumber: number, dropIndex: number, weight: number, reps: number, setType = dropIndex > 0 ? "drop" : "normal") => ({
  workoutExerciseId: "we",
  setNumber,
  dropIndex,
  setType,
  unilateral: false,
  weight,
  reps,
  repsRight: null as number | null,
  weightRight: null as number | null,
});
/** A unilateral row: left in weight/reps, right in weightRight/repsRight. */
const u = (setNumber: number, dropIndex: number, left: [number, number], right: [number, number], setType = dropIndex > 0 ? "drop" : "normal") => ({
  ...r(setNumber, dropIndex, left[0], left[1], setType),
  unilateral: true,
  weightRight: right[0],
  repsRight: right[1],
});
const weightOf = (weight: number | null) => weight ?? 0;

describe("repRangeOf", () => {
  it("puts every rep count in exactly one range, with no gap", () => {
    for (let reps = 1; reps <= 50; reps++) {
      const ranges = REP_RANGES.filter((r) => reps >= r.min && reps <= r.max);
      expect(ranges, `${reps} reps`).toHaveLength(1);
      expect(repRangeOf(reps)).toBe(ranges[0].key);
    }
  });

  it("counts the counts that used to fall between ranges", () => {
    expect(repRangeOf(1)).toBe("1");
    expect(repRangeOf(2)).toBe("2-5");
    // Half reps: only the finished ones count.
    expect([1.5, 5.5, 8.5, 14.5].map(repRangeOf)).toEqual(["1", "2-5", "6-8", "9-14"]);
    expect(repRangeOf(7)).toBe("6-8");
    expect(repRangeOf(13)).toBe("9-14");
    expect(repRangeOf(14)).toBe("9-14");
    expect(repRangeOf(15)).toBe("15+");
    expect(repRangeOf(0)).toBeNull();
  });
});

describe("summarizeSets", () => {
  it("normal sets: same numbers as the per-row computation used before", () => {
    const rows = [r(1, 0, 60, 8), r(2, 0, 65, 6), r(3, 0, 70, 3)];
    const s = summarizeSets(rows, weightOf);
    expect(s.sets).toBe(3);
    expect(s.volume).toBe(60 * 8 + 65 * 6 + 70 * 3);
    expect(s.bilateral?.maxWeight).toBe(70);
    expect(s.bilateral?.oneRepMax).toBeCloseTo(Math.max(...rows.map((x) => x.weight * (1 + x.reps / 30))));
    expect(s.bilateral?.prByRange).toEqual({ "2-5": 70, "6-8": 65 });
    expect(s.left).toBeNull();
    expect(s.right).toBeNull();
  });

  it("half reps count for half in the volume and the 1RM", () => {
    const s = summarizeSets([r(1, 0, 60, 8.5)], weightOf);
    expect(s.volume).toBe(510);
    expect(s.bilateral?.oneRepMax).toBeCloseTo(77);
    expect(s.bilateral?.prByRange).toEqual({ "6-8": 60 });
  });

  it("mixed session: volume adds every step, sets count distinct sets, records use main steps", () => {
    const rows = [
      r(1, 0, 60, 8),
      r(2, 0, 70, 8, "drop"),
      r(2, 1, 56, 8),
      r(2, 2, 44, 10),
      r(3, 0, 50, 15),
    ];
    const s = summarizeSets(rows, weightOf);
    expect(s.volume).toBe(60 * 8 + 70 * 8 + 56 * 8 + 44 * 10 + 50 * 15);
    expect(s.sets).toBe(3);
    expect(s.bilateral?.maxWeight).toBe(70);
    expect(s.bilateral?.oneRepMax).toBeCloseTo(70 * (1 + 8 / 30));
    // The 10-rep drop step at 44 kg is not a 9-14 record; the main 70 kg is a 6-8 one.
    expect(s.bilateral?.prByRange).toEqual({ "6-8": 70, "15+": 50 });
  });
});

describe("summarizeSets — unilateral", () => {
  it("volume adds both sides; records stay per side", () => {
    const s = summarizeSets([u(1, 0, [12, 10], [10, 9]), u(2, 0, [12, 8], [12, 8])], weightOf);
    expect(s.volume).toBe(12 * 10 + 10 * 9 + 12 * 8 + 12 * 8);
    expect(s.sets).toBe(2);
    expect(s.bilateral).toBeNull();
    expect(s.left).toEqual({ maxWeight: 12, oneRepMax: expect.closeTo(12 * (1 + 10 / 30)), prByRange: { "9-14": 12, "6-8": 12 } });
    expect(s.right?.maxWeight).toBe(12);
    expect(s.right?.prByRange).toEqual({ "9-14": 10, "6-8": 12 });
  });

  it("unilateral + drop: volume adds every step on both sides, records read the main step", () => {
    const rows = [u(1, 0, [12, 10], [10, 10], "drop"), u(1, 1, [9, 10], [7.5, 10]), u(1, 2, [7, 12], [6, 11])];
    const s = summarizeSets(rows, weightOf);
    expect(s.volume).toBe(12 * 10 + 10 * 10 + 9 * 10 + 7.5 * 10 + 7 * 12 + 6 * 11);
    expect(s.sets).toBe(1);
    expect(s.left?.maxWeight).toBe(12);
    expect(s.right?.maxWeight).toBe(10);
    // The 12-rep drop step is lighter: it must not become the 9-14 record.
    expect(s.left?.prByRange).toEqual({ "9-14": 12 });
  });

  it("mixed session: one volume, never a side compared with a bilateral set", () => {
    const rows = [r(1, 0, 20, 8), u(2, 0, [12, 10], [12, 10]), r(3, 0, 22, 6)];
    const s = summarizeSets(rows, weightOf);
    expect(s.volume).toBe(20 * 8 + 12 * 10 * 2 + 22 * 6);
    expect(s.sets).toBe(3);
    expect(s.bilateral?.maxWeight).toBe(22);
    expect(s.left?.maxWeight).toBe(12);
    expect(s.right?.maxWeight).toBe(12);
  });
});

describe("computeStreakWeeks — Paris weeks on a UTC server", () => {
  // The suite runs with TZ=UTC, like the server: these are Paris wall-clock times.
  const paris = (iso: string) => new Date(`${iso}+02:00`);

  it("counts a Monday 00:30 session in the new week (22:30 UTC on Sunday)", () => {
    const sessions = [paris("2026-10-12T19:00:00"), paris("2026-10-19T00:30:00")];
    // Goal 1: the week of the 12th and the week of the 19th are both met.
    expect(computeStreakWeeks(sessions, 1, paris("2026-10-19T10:00:00"))).toBe(2);
  });

  it("keeps a Sunday 23:00 session in its own week", () => {
    const sessions = [paris("2026-10-13T19:00:00"), paris("2026-10-18T23:00:00")];
    expect(computeStreakWeeks(sessions, 2, paris("2026-10-18T23:30:00"))).toBe(1);
    // On Monday the new week has nothing yet: it hasn't failed, the streak keeps last week.
    expect(computeStreakWeeks(sessions, 2, paris("2026-10-19T00:30:00"))).toBe(1);
  });

  it("walks back across the October DST change", () => {
    // Weeks of 19 Oct (UTC+2 then +1 from Sunday 25) and 26 Oct (UTC+1).
    const sessions = [new Date("2026-10-25T22:30:00Z") /* Sun 25, 23:30 Paris */, new Date("2026-10-25T23:30:00Z") /* Mon 26, 00:30 Paris */];
    expect(computeStreakWeeks(sessions, 1, new Date("2026-10-26T12:00:00Z"))).toBe(2);
  });
});

describe("computeStreakWeeks — the week in progress", () => {
  const paris = (iso: string) => new Date(`${iso}+02:00`);
  // Goal 2 per week; weeks of 28 Sep, 5 Oct and 12 Oct are met.
  const met = ["2026-09-29", "2026-10-01", "2026-10-06", "2026-10-08", "2026-10-13", "2026-10-15"].map((d) => paris(`${d}T18:00:00`));
  const wednesday = paris("2026-10-21T12:00:00"); // week of 19 Oct, in progress

  it("does not reset the streak while the current week isn't reached yet", () => {
    expect(computeStreakWeeks(met, 2, wednesday)).toBe(3);
    expect(computeStreakWeeks([...met, paris("2026-10-20T18:00:00")], 2, wednesday)).toBe(3);
  });

  it("counts the current week as soon as it is reached", () => {
    const thisWeek = [paris("2026-10-19T18:00:00"), paris("2026-10-20T18:00:00")];
    expect(computeStreakWeeks([...met, ...thisWeek], 2, wednesday)).toBe(4);
  });

  it("resets once a finished week has failed", () => {
    // The week of 19 Oct ends with one session: on Monday 26 it has failed.
    const oneLastWeek = [...met, paris("2026-10-20T18:00:00")];
    expect(computeStreakWeeks(oneLastWeek, 2, paris("2026-10-25T23:30:00"))).toBe(3); // Sunday night: still in progress
    expect(computeStreakWeeks(oneLastWeek, 2, new Date("2026-10-25T23:30:00Z"))).toBe(0); // Monday 26, 00:30 in Paris
  });

  it("counts only the weeks after the last failed one", () => {
    // Week of 5 Oct missed (one session): only 12 Oct counts behind the current week.
    const gap = met.filter((d) => d.getTime() !== paris("2026-10-08T18:00:00").getTime());
    expect(computeStreakWeeks(gap, 2, wednesday)).toBe(1);
  });

  it("is 0 with no session at all", () => {
    expect(computeStreakWeeks([], 2, wednesday)).toBe(0);
  });
});

describe("bestStreakWeeks / activeWeeks — profile key figures", () => {
  // Paris Mondays: 2026-11-02, 11-09, 11-16, 11-23, 11-30; today = 2026-12-03
  const d = (s: string) => new Date(`${s}T10:00:00Z`);
  const today = d("2026-12-03");
  const days = ["2026-11-03", "2026-11-05", "2026-11-10", "2026-11-12", "2026-11-17", "2026-11-19", "2026-11-30", "2026-12-02"].map(d);

  it("bestStreakWeeks keeps the longest run, not the current one", () => {
    expect(bestStreakWeeks(days, 2, today)).toBe(3);
    expect(computeStreakWeeks(days, 2, today)).toBe(1);
  });
  it("bestStreakWeeks is 0 with no session", () => {
    expect(bestStreakWeeks([], 3, today)).toBe(0);
  });
  it("activeWeeks counts weeks with a session since sign-up", () => {
    expect(activeWeeks(days, d("2026-11-04"), today)).toEqual({ active: 4, total: 5 });
  });
  it("activeWeeks counts the sign-up week even with no session", () => {
    expect(activeWeeks([], d("2026-12-02"), today)).toEqual({ active: 0, total: 1 });
  });
});

describe("jours des séances avec au moins une série", () => {
  const d = (iso: string) => new Date(iso);
  it("ignore une séance démarrée sans série", () => {
    const sessions = [
      { id: "a", date: d("2026-12-01T10:00:00Z"), createdAt: d("2026-11-30T10:00:00Z") },
      { id: "vide", date: d("2026-12-02T10:00:00Z"), createdAt: d("2026-12-02T10:00:00Z") },
      { id: "b", date: null, createdAt: d("2026-12-03T10:00:00Z") },
    ];
    expect(loggedSessionDays(sessions, [{ workoutId: "a" }, { workoutId: "a" }, { workoutId: "b" }])).toEqual([
      d("2026-12-01T10:00:00Z"),
      d("2026-12-03T10:00:00Z"),
    ]);
  });
  it("aucune série : aucun jour", () => {
    expect(loggedSessionDays([{ id: "a", date: null, createdAt: d("2026-12-01T10:00:00Z") }], [])).toEqual([]);
  });
});
