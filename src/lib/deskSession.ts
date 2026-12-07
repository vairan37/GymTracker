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

/** Last `n` 1RM estimates, scaled to 0–1 against the highest of them. */
export function progressionBars(history: readonly LiftPoint[], n = 8): number[] {
  const values = history.flatMap((p) => (p.oneRepMax == null ? [] : [p.oneRepMax])).slice(-n);
  const max = Math.max(0, ...values);
  if (max <= 0) return [];
  return values.map((v) => v / max);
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

export function createCta(
  mode: CreateMode,
  opts: { checkedCount: number; templateName: string | null; name: string }
): { label: string; disabled: boolean } {
  const noName = opts.name.trim() === "";
  switch (mode) {
    case "muscles":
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
