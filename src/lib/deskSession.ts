import type { LiftPoint } from "@/lib/stats";
import { formatRest, progress, remainingMs, type RestTimer } from "@/lib/restTimer";

/**
 * Pure helpers for the desktop new-workout page and live session.
 */

/** Whole minutes since the oldest logged set; null before the first one. */
export function elapsedMinutes(createdAts: readonly string[], now: number): number | null {
  if (createdAts.length === 0) return null;
  const start = Math.min(...createdAts.map((c) => Date.parse(c)));
  return Math.max(0, Math.floor((now - start) / 60_000));
}

/** Shortest bar, so the lowest session still shows. */
const MIN_BAR = 0.15;

/**
 * Last `n` 1RM estimates as bar heights, spread between the lowest (0.15)
 * and the highest (1): 1RMs vary by a few kilos, scaled from zero they would
 * all look the same height.
 */
export function progressionBars(history: readonly LiftPoint[], n = 8): number[] {
  const values = history.flatMap((p) => (p.oneRepMax == null ? [] : [p.oneRepMax])).slice(-n);
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (max === min) return values.map(() => 1);
  return values.map((v) => Math.round((MIN_BAR + ((1 - MIN_BAR) * (v - min)) / (max - min)) * 1000) / 1000);
}

/**
 * On desktop the session page shows the rest ring and the exercise list
 * itself, so the island stays away there; elsewhere it still shows the rest.
 */
export function hideIslandOnDesk(opts: {
  isDesktop: boolean;
  pathname: string;
  timerHref?: string;
  sessionHref?: string;
}): boolean {
  if (!opts.isDesktop) return false;
  return opts.timerHref === opts.pathname || opts.sessionHref === opts.pathname;
}

export type RestCardState =
  | { kind: "off" }
  | { kind: "idle"; label: string }
  | { kind: "running"; label: string; progress: number };

export function restCardState(timer: RestTimer | null, restSeconds: number, now: number): RestCardState {
  if (timer) return { kind: "running", label: formatRest(remainingMs(timer, now)), progress: progress(timer, now) };
  if (restSeconds <= 0) return { kind: "off" };
  return { kind: "idle", label: formatRest(restSeconds * 1000) };
}

export type CreateMode = "muscles" | "exercises" | "template";

/** Most exercises `POST /api/workouts/{id}/suggest-exercises` takes at once. */
export const MAX_SUGGESTED = 50;

export function createCta(
  mode: CreateMode,
  opts: { checkedCount: number; templateName: string | null; name: string }
): { label: string; disabled: boolean } {
  const noName = opts.name.trim() === "";
  switch (mode) {
    case "muscles":
      if (opts.checkedCount > MAX_SUGGESTED) return { label: `${MAX_SUGGESTED} exercices au plus`, disabled: true };
      return {
        label: `Créer avec ${opts.checkedCount} exercice${opts.checkedCount > 1 ? "s" : ""}`,
        disabled: noName || opts.checkedCount === 0,
      };
    case "exercises":
      return { label: "Créer et ajouter des exercices", disabled: noName };
    case "template":
      return {
        label: opts.templateName ? `Créer depuis ${opts.templateName}` : "Créer depuis une séance type",
        disabled: noName || opts.templateName == null,
      };
  }
}

export type EnterKey = Pick<
  KeyboardEvent,
  "key" | "repeat" | "shiftKey" | "ctrlKey" | "altKey" | "metaKey" | "isComposing"
>;

export type EnterTarget = {
  tagName: string;
  type: string;
  isContentEditable: boolean;
  /** Inside a button, link, menu, dialog…: Enter belongs to that control. */
  interactive: boolean;
};

/** Desktop live session: does this Enter press log the set? Only on the page itself, never on a control. */
export function enterLogsSet(e: EnterKey, t: EnterTarget): boolean {
  if (e.key !== "Enter" || e.repeat || e.isComposing) return false;
  if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return false;
  if (t.interactive || t.isContentEditable || t.tagName === "TEXTAREA" || t.tagName === "SELECT") return false;
  if (t.tagName === "INPUT" && t.type === "text") return false;
  return true;
}
