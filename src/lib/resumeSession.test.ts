import { describe, expect, it } from "vitest";
import { readMarker, restoredExerciseIndex, resumeTarget, runningSessionHref, RESUME_WINDOW_MS } from "./resumeSession";

const href = "/workouts/abc/active";
const now = 1_800_000_000_000;
const base = { marker: { href, at: now - 60_000 }, now, pathname: "/workouts", search: "", launched: true };

describe("resumeTarget", () => {
  it("goes back to the session on a relaunch at the start_url", () => {
    expect(resumeTarget(base)).toBe(href);
  });

  it("stays put when it is not a launch of the installed app", () => {
    expect(resumeTarget({ ...base, launched: false })).toBeNull();
  });

  it("stays put on another page or with a query", () => {
    expect(resumeTarget({ ...base, pathname: "/" })).toBeNull();
    expect(resumeTarget({ ...base, search: "?x=1" })).toBeNull();
  });

  it("stays put without a session, or one left too long ago", () => {
    expect(resumeTarget({ ...base, marker: null })).toBeNull();
    expect(resumeTarget({ ...base, marker: { href, at: now - RESUME_WINDOW_MS - 1 } })).toBeNull();
    expect(resumeTarget({ ...base, marker: { href, at: now + 60_000 } })).toBeNull();
  });
});

describe("readMarker", () => {
  it("reads a valid marker and refuses anything else", () => {
    expect(readMarker(JSON.stringify({ href, at: 1 }))).toEqual({ href, at: 1 });
    expect(readMarker(null)).toBeNull();
    expect(readMarker("{")).toBeNull();
    expect(readMarker(JSON.stringify({ href: "https://evil.example", at: 1 }))).toBeNull();
    expect(readMarker(JSON.stringify({ href }))).toBeNull();
  });
});

describe("runningSessionHref", () => {
  it("is the session's page while it is recent, null otherwise", () => {
    expect(runningSessionHref({ href, at: now - 60_000 }, now)).toBe(href);
    expect(runningSessionHref({ href, at: now - RESUME_WINDOW_MS - 1 }, now)).toBeNull();
    expect(runningSessionHref(null, now)).toBeNull();
  });
});

describe("restoredExerciseIndex", () => {
  const ids = ["we1", "we2", "we3"];

  it("goes back to the exercise last shown in this session", () => {
    expect(restoredExerciseIndex(JSON.stringify({ workoutId: "w1", exerciseId: "we3" }), "w1", ids)).toBe(2);
  });

  it("starts at the first exercise for another session", () => {
    expect(restoredExerciseIndex(JSON.stringify({ workoutId: "w2", exerciseId: "we3" }), "w1", ids)).toBe(0);
  });

  it("starts at the first exercise when the remembered one is gone (removed or swapped)", () => {
    expect(restoredExerciseIndex(JSON.stringify({ workoutId: "w1", exerciseId: "gone" }), "w1", ids)).toBe(0);
  });

  it("starts at the first exercise without a valid memory", () => {
    expect(restoredExerciseIndex(null, "w1", ids)).toBe(0);
    expect(restoredExerciseIndex("not json", "w1", ids)).toBe(0);
    expect(restoredExerciseIndex(JSON.stringify({ workoutId: "w1" }), "w1", ids)).toBe(0);
  });
});
