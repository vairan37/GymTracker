/**
 * "Simuler ma semaine": what a week made of some templates would give,
 * from their planned sets only — no need to train two weeks to find out a
 * muscle is left out.
 */
import { MUSCLE_GROUPS, muscleGroupOf, secondaryGroupOf, type MuscleSlug } from "./muscles";

export type SimExercise = {
  target: string;
  bodyPart: string;
  secondaryMuscles: readonly string[];
  plannedSets: number;
  plannedSetType: string;
  dropSteps: number;
  dropScope: string;
  /** "duration" and "distance": each set lasts its planned time, or the time its distance takes, instead of SET_SECONDS. */
  trackMode?: string;
  plannedDurationSec?: number | null;
  plannedDistanceKm?: number | null;
};

export type SimTemplate = { id: string; name: string; exercises: readonly SimExercise[] };

/** Template id → times per week (0 = left out). */
export type WeekPlan = Record<string, number>;

/** A secondary muscle earns this share of each set. */
export const SECONDARY_SHARE = 0.5;
/** Weekly sets per muscle: under MIN is too little, over MAX a lot (common hypertrophy guideline). */
export const WEEKLY_SETS_MIN = 10;
export const WEEKLY_SETS_MAX = 20;
/** Above this, two opposite muscle groups are out of balance. */
export const BALANCE_MAX_RATIO = 1.5;

export type MuscleVolume = { slug: MuscleSlug; label: string; sets: number };
export type VolumeStatus = "low" | "ok" | "high";

/**
 * Sets per muscle group over the week, every group present: the primary
 * muscle counts each planned set, each other group among its secondary
 * muscles half of it (a group is counted once per exercise).
 */
export function weeklyMuscleSets(templates: readonly SimTemplate[], plan: WeekPlan): MuscleVolume[] {
  const sets = new Map<MuscleSlug, number>();
  const add = (slug: MuscleSlug, n: number) => sets.set(slug, (sets.get(slug) ?? 0) + n);
  for (const t of templates) {
    const times = plan[t.id] ?? 0;
    if (times <= 0) continue;
    for (const ex of t.exercises) {
      const n = ex.plannedSets * times;
      const primary = muscleGroupOf(ex);
      add(primary, n);
      const secondary = new Set(ex.secondaryMuscles.map(secondaryGroupOf).filter((g): g is MuscleSlug => g != null));
      secondary.delete(primary);
      for (const g of secondary) add(g, n * SECONDARY_SHARE);
    }
  }
  return MUSCLE_GROUPS.map((g) => ({ slug: g.slug, label: g.label, sets: sets.get(g.slug) ?? 0 }));
}

export function volumeStatus(sets: number): VolumeStatus {
  if (sets < WEEKLY_SETS_MIN) return "low";
  return sets > WEEKLY_SETS_MAX ? "high" : "ok";
}

const BALANCE_PAIRS: { left: { label: string; muscles: MuscleSlug[] }; right: { label: string; muscles: MuscleSlug[] } }[] = [
  { left: { label: "Poussée", muscles: ["pectoraux", "epaules"] }, right: { label: "Tirage", muscles: ["dos"] } },
  { left: { label: "Quadriceps", muscles: ["quadriceps"] }, right: { label: "Ischios", muscles: ["ischios"] } },
  { left: { label: "Biceps", muscles: ["biceps"] }, right: { label: "Triceps", muscles: ["triceps"] } },
];

export type Balance = {
  left: { label: string; sets: number };
  right: { label: string; sets: number };
  /** Bigger side over smaller side; Infinity when one side is 0. */
  ratio: number;
  ok: boolean;
};

/** Opposite groups side by side; a pair with nothing on either side is left out. */
export function muscleBalance(volumes: readonly MuscleVolume[]): Balance[] {
  const total = (muscles: MuscleSlug[]) =>
    volumes.filter((v) => muscles.includes(v.slug)).reduce((sum, v) => sum + v.sets, 0);
  return BALANCE_PAIRS.flatMap(({ left, right }) => {
    const l = total(left.muscles);
    const r = total(right.muscles);
    if (l === 0 && r === 0) return [];
    const ratio = Math.min(l, r) === 0 ? Infinity : Math.max(l, r) / Math.min(l, r);
    return [{ left: { label: left.label, sets: l }, right: { label: right.label, sets: r }, ratio, ok: ratio <= BALANCE_MAX_RATIO }];
  });
}

/**
 * The verdict shown next to a pair: « Équilibré », or the weak side to work
 * on (« Tirage à renforcer »), worded so it can't read as « there is more ».
 */
export function balanceAdvice(b: Balance): string {
  if (b.ok) return "Équilibré";
  return `${b.left.sets < b.right.sets ? b.left.label : b.right.label} à renforcer`;
}

/** Seconds of effort per set, and per extra drop step (no rest in between). */
export const SET_SECONDS = 40;
export const DROP_STEP_SECONDS = 20;
/** Rough pace of a distance set, a slow run: 6 min per km. */
export const SECONDS_PER_KM = 360;

/** Rough length of one session: effort, drop steps, and the rest between sets; rounded to 5 min. */
export function sessionMinutes(template: SimTemplate, restSeconds: number): number {
  let sets = 0;
  let dropSteps = 0;
  // Effort of the duration and distance sets beyond the SET_SECONDS counted for every set.
  let extraSeconds = 0;
  for (const ex of template.exercises) {
    sets += ex.plannedSets;
    if (ex.trackMode === "duration") {
      extraSeconds += ex.plannedSets * ((ex.plannedDurationSec ?? SET_SECONDS) - SET_SECONDS);
      continue;
    }
    if (ex.trackMode === "distance") {
      const effort = ex.plannedDistanceKm != null ? ex.plannedDistanceKm * SECONDS_PER_KM : SET_SECONDS;
      extraSeconds += ex.plannedSets * (effort - SET_SECONDS);
      continue;
    }
    if (ex.plannedSetType === "drop") {
      dropSteps += Math.max(0, ex.dropSteps - 1) * (ex.dropScope === "all" ? ex.plannedSets : Math.min(1, ex.plannedSets));
    }
  }
  if (sets === 0) return 0;
  const seconds =
    sets * SET_SECONDS + extraSeconds + dropSteps * DROP_STEP_SECONDS + (sets - 1) * Math.max(0, restSeconds);
  return Math.max(5, Math.round(seconds / 300) * 5);
}

/** Sessions in the simulated week. */
export function sessionsPerWeekOf(plan: WeekPlan): number {
  return Object.values(plan).reduce((sum, n) => sum + Math.max(0, n), 0);
}

export type TemplateSummary = { minutes: number; sets: number; exercises: number; muscles: MuscleVolume[] };

/** One template on its own: estimated time, planned sets, and sets per muscle (most first, worked muscles only). */
export function templateSummary(template: SimTemplate, restSeconds: number): TemplateSummary {
  return {
    minutes: sessionMinutes(template, restSeconds),
    sets: template.exercises.reduce((n, e) => n + e.plannedSets, 0),
    exercises: template.exercises.length,
    muscles: weeklyMuscleSets([template], { [template.id]: 1 })
      .filter((m) => m.sets > 0)
      .sort((a, b) => b.sets - a.sets),
  };
}

/** Time spent training in the simulated week. */
export function weeklyMinutes(templates: readonly SimTemplate[], plan: WeekPlan, restSeconds: number): number {
  return templates.reduce((n, t) => n + sessionMinutes(t, restSeconds) * (plan[t.id] ?? 0), 0);
}
