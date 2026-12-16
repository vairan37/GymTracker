"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { ArrowLeft, Check, Info, Minus, Plus, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useBackClose } from "@/lib/useBackClose";
import {
  BALANCE_MAX_RATIO,
  DROP_STEP_SECONDS,
  SECONDARY_SHARE,
  SET_SECONDS,
  WEEKLY_SETS_MAX,
  WEEKLY_SETS_MIN,
  muscleBalance,
  sessionMinutes,
  sessionsPerWeekOf,
  volumeStatus,
  weeklyMuscleSets,
  type MuscleVolume,
  type SimTemplate,
  type VolumeStatus,
  type WeekPlan,
} from "@/lib/stats";

export const MAX_TIMES = 7;

export const STATUS: Record<
  VolumeStatus,
  { label: string; className: string; bar: string }
> = {
  low: {
    label: "Insuffisant",
    className: "text-amber-600",
    bar: "bg-amber-500",
  },
  ok: { label: "Bon", className: "text-emerald-600", bar: "bg-emerald-500" },
  high: { label: "Beaucoup", className: "text-accent-700", bar: "bg-accent" },
};

export const sets = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 1,
});

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

/**
 * Weekly goal as one segment per session: filled for each simulated
 * session, empty for the ones still missing, lighter past the goal.
 */
export function GoalMeter({
  sessions,
  goal,
  bare = false,
}: {
  sessions: number;
  goal: number;
  /** Without the title line (shown above it on desktop). */ bare?: boolean;
}) {
  const reached = sessions >= goal;
  const segments = Math.max(goal, sessions);
  return (
    <div className="mt-4">
      {!bare && (
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-medium">Objectif de la semaine</span>
          <span
            className={clsx(
              "flex items-center gap-1 font-semibold tabular-nums",
              reached ? "text-emerald-600" : "text-amber-600",
            )}
          >
            {reached && <Check className="h-4 w-4" strokeWidth={3} />}
            {sessions}/{goal}
          </span>
        </div>
      )}
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={goal}
        aria-valuenow={sessions}
        aria-label={`${sessions} séances sur un objectif de ${goal}`}
        className="mt-2 flex gap-1.5"
      >
        {Array.from({ length: segments }, (_, i) => (
          <span
            key={i}
            className={clsx(
              "h-2.5 flex-1 rounded-full transition-colors duration-200",
              i >= sessions
                ? "bg-border"
                : i >= goal
                  ? "bg-emerald-500/40"
                  : reached
                    ? "bg-emerald-500"
                    : "bg-amber-500",
            )}
          />
        ))}
      </div>
      {!reached && (
        <p className="mt-1.5 text-xs text-muted">
          Il manque {goal - sessions} séance{goal - sessions > 1 ? "s" : ""}
        </p>
      )}
    </div>
  );
}

/** The "i" of the page: how every figure is computed, kept out of the page itself. */
export function SimulationHelp({ restSeconds }: { restSeconds: number }) {
  const ratio = new Intl.NumberFormat("fr-FR").format(BALANCE_MAX_RATIO);
  const [open, setOpen] = useState(false);
  useBackClose(open, () => setOpen(false));
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          aria-label="Comment la simulation est calculée"
          className="shrink-0 rounded-full border border-border p-2 text-muted active:bg-border"
        >
          <Info className="h-5 w-5" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-black/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[70] max-h-[85dvh] w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-border bg-background p-5 shadow-xl">
          <div className="flex items-start justify-between gap-3">
            <Dialog.Title className="font-heading text-lg font-bold">
              La simulation
            </Dialog.Title>
            <Dialog.Close
              aria-label="Fermer"
              className="rounded-full p-1 text-muted active:bg-border"
            >
              <X className="h-5 w-5" />
            </Dialog.Close>
          </div>
          <Dialog.Description className="mt-1 text-sm text-muted">
            Tout part des séries prévues dans tes templates, × le nombre de fois
            par semaine. Rien n&apos;est enregistré.
          </Dialog.Description>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="font-semibold">Séries par muscle</dt>
              <dd className="text-muted">
                Chaque série compte en entier pour le muscle principal de
                l&apos;exercice, et pour {SECONDARY_SHARE * 100} % pour ses
                muscles secondaires. Repère : moins de {WEEKLY_SETS_MIN} séries
                par semaine = insuffisant, {WEEKLY_SETS_MIN} à {WEEKLY_SETS_MAX}{" "}
                = bon (zone verte), plus de {WEEKLY_SETS_MAX} = beaucoup.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Équilibre</dt>
              <dd className="text-muted">
                Compare les muscles opposés : poussée (pecs + épaules) / tirage
                (dos), quadriceps / ischios, biceps / triceps. Alerte au-delà de{" "}
                {ratio} série d&apos;un côté pour 1 de l&apos;autre.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Durée par séance</dt>
              <dd className="text-muted">
                Séries prévues × ≈ {SET_SECONDS} s d&apos;effort, +{" "}
                {restSeconds} s de repos entre les séries (ton réglage), +{" "}
                {DROP_STEP_SECONDS} s par palier dégressif. Arrondie à 5 min.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Objectif</dt>
              <dd className="text-muted">
                Le total des séances de la semaine, comparé à ton objectif des
                Paramètres.
              </dd>
            </div>
          </dl>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** The week plan: every template once a week to start with; unchecking keeps its count for later. */
export function useWeekPlan(templates: readonly SimTemplate[]) {
  const [plan, setPlan] = useState<WeekPlan>(() =>
    Object.fromEntries(templates.map((t) => [t.id, 1])),
  );
  // Last count of an unchecked template, given back when it is checked again.
  const [lastTimes, setLastTimes] = useState<WeekPlan>({});

  function setTimes(id: string, times: number) {
    setPlan((p) => ({ ...p, [id]: Math.min(MAX_TIMES, Math.max(0, times)) }));
  }

  function toggle(id: string, checked: boolean) {
    if (checked) setTimes(id, lastTimes[id] || 1);
    else {
      setLastTimes((l) => ({ ...l, [id]: plan[id] }));
      setTimes(id, 0);
    }
  }

  return { plan, setTimes, toggle };
}

/** Weekly sets per muscle, with the 10–20 band behind each bar. */
export function MuscleBars({
  shown,
  scale,
}: {
  shown: readonly MuscleVolume[];
  scale: number;
}) {
  return (
    <ul className="mt-3 space-y-2">
      {shown.map((v) => {
        const status = v.slug === "cardio" ? null : volumeStatus(v.sets);
        return (
          <li
            key={v.slug}
            className="grid grid-cols-[6.5rem_1fr_2.5rem_5.5rem] items-center gap-2 text-sm"
          >
            <span className="truncate">{v.label}</span>
            <span className="relative h-2 overflow-hidden rounded-full bg-border">
              {/* The 10–20 band, behind the bar. */}
              <span
                aria-hidden
                className="absolute inset-y-0 bg-emerald-500/15"
                style={{
                  left: `${(WEEKLY_SETS_MIN / scale) * 100}%`,
                  width: `${((WEEKLY_SETS_MAX - WEEKLY_SETS_MIN) / scale) * 100}%`,
                }}
              />
              <span
                className={clsx(
                  "absolute inset-y-0 left-0 rounded-full",
                  status ? STATUS[status].bar : "bg-muted",
                )}
                style={{ width: `${(v.sets / scale) * 100}%` }}
              />
            </span>
            <span className="text-right font-medium tabular-nums">
              {sets.format(v.sets)}
            </span>
            <span
              className={clsx(
                "text-xs",
                status ? STATUS[status].className : "text-muted",
              )}
            >
              {status
                ? v.sets === 0
                  ? "Pas travaillé"
                  : STATUS[status].label
                : ""}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Opposite muscle groups: balanced, or which side needs more. */
export function BalanceList({
  balance,
}: {
  balance: ReturnType<typeof muscleBalance>;
}) {
  return (
    <ul className="mt-2 space-y-1.5 text-sm">
      {balance.map((b) => (
        <li
          key={b.left.label}
          className="flex items-center justify-between gap-3"
        >
          <span>
            {b.left.label}{" "}
            <span className="font-medium tabular-nums">
              {sets.format(b.left.sets)}
            </span>
            <span className="text-muted"> / </span>
            {b.right.label}{" "}
            <span className="font-medium tabular-nums">
              {sets.format(b.right.sets)}
            </span>
          </span>
          <span
            className={clsx(
              "shrink-0 text-xs",
              b.ok ? "text-emerald-600" : "text-amber-600",
            )}
          >
            {b.ok
              ? "Équilibré"
              : `Plus de ${b.left.sets > b.right.sets ? b.right.label.toLowerCase() : b.left.label.toLowerCase()}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Desktop balance as a versus bar: each side fills from its outer edge toward
 * the centre mark, scaled on the bigger side of the pair, so a balanced pair
 * nearly meets in the middle and a weak side leaves a gap.
 */
export function BalanceVersus({
  balance,
}: {
  balance: ReturnType<typeof muscleBalance>;
}) {
  return (
    <ul className="mt-3 flex flex-col gap-4 text-sm">
      {balance.map((b) => {
        const max = Math.max(b.left.sets, b.right.sets, 1);
        const weak = b.ok
          ? null
          : b.left.sets < b.right.sets
            ? "left"
            : "right";
        const side = (s: "left" | "right") =>
          weak === s ? "bg-amber-500" : "bg-accent";
        return (
          <li key={b.left.label}>
            <div className="grid grid-cols-[1fr_auto_1fr] items-baseline gap-3">
              <span className="truncate">
                {b.left.label}{" "}
                <span className="font-semibold tabular-nums">
                  {sets.format(b.left.sets)}
                </span>
              </span>
              <span
                className={clsx(
                  "text-xs",
                  b.ok ? "text-emerald-600" : "text-amber-600",
                )}
              >
                {b.ok
                  ? "Équilibré"
                  : `Plus de ${weak === "left" ? b.left.label.toLowerCase() : b.right.label.toLowerCase()}`}
              </span>
              <span className="truncate text-right">
                <span className="font-semibold tabular-nums">
                  {sets.format(b.right.sets)}
                </span>{" "}
                {b.right.label}
              </span>
            </div>
            <div
              className="relative mt-1.5 flex h-2.5 gap-1.5"
              role="img"
              aria-label={`${b.left.label} ${sets.format(b.left.sets)} contre ${b.right.label} ${sets.format(b.right.sets)}`}
            >
              <div className="h-full flex-1 overflow-hidden rounded-full bg-surface">
                <div
                  className={clsx("h-full rounded-full", side("left"))}
                  style={{ width: `${(b.left.sets / max) * 100}%` }}
                />
              </div>
              <div className="flex h-full flex-1 justify-end overflow-hidden rounded-full bg-surface">
                <div
                  className={clsx("h-full rounded-full", side("right"))}
                  style={{ width: `${(b.right.sets / max) * 100}%` }}
                />
              </div>
              <span className="absolute top-1/2 left-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground" />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * "Simuler ma semaine": pick templates and how many times each one comes in
 * a week, see the weekly sets per muscle (secondary muscles at half),
 * opposite groups' balance, each session's length and the weekly goal.
 * Everything is computed from the planned sets, nothing is saved.
 */
export function WeekSimulation({
  templates,
  restSeconds,
  weeklyGoal,
}: {
  templates: SimTemplate[];
  restSeconds: number;
  weeklyGoal: number;
}) {
  const { plan, setTimes, toggle } = useWeekPlan(templates);

  const volumes = useMemo(
    () => weeklyMuscleSets(templates, plan),
    [templates, plan],
  );
  const balance = useMemo(() => muscleBalance(volumes), [volumes]);
  const sessions = sessionsPerWeekOf(plan);
  // Cardio has no set guideline: shown only when the week has some.
  const shown = volumes.filter((v) => v.slug !== "cardio" || v.sets > 0);
  const scale = Math.max(WEEKLY_SETS_MAX + 5, ...shown.map((v) => v.sets));

  return (
    <div className="mx-auto max-w-lg px-4 pb-8">
      <div className="flex items-center gap-3 pt-4">
        <Link
          href="/workouts"
          aria-label="Retour aux séances"
          className="rounded-full border border-border p-2 text-muted"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="flex-1 text-xl font-heading font-bold">
          Simuler ma semaine
        </h1>
        <SimulationHelp restSeconds={restSeconds} />
      </div>

      {templates.length === 0 ? (
        <p className="mt-6 text-sm text-muted">
          Crée d&apos;abord un template : la simulation part de tes séances
          types.
        </p>
      ) : (
        <>
          <section className="mt-5">
            <h2 className="text-sm font-medium text-muted">Ma semaine type</h2>
            <ul className="mt-2 divide-y divide-border rounded-xl border border-border bg-surface">
              {templates.map((t) => {
                const times = plan[t.id] ?? 0;
                const on = times > 0;
                return (
                  <li
                    key={t.id}
                    className="flex items-center gap-3 px-3 py-2.5"
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={(e) => toggle(t.id, e.target.checked)}
                      aria-label={`Compter ${t.name}`}
                      className="h-4 w-4 shrink-0 accent-[var(--accent)]"
                    />
                    <span
                      className={clsx(
                        "min-w-0 flex-1 truncate",
                        !on && "text-muted",
                      )}
                    >
                      {t.name}
                    </span>
                    <div
                      className={clsx(
                        "flex shrink-0 items-center gap-1",
                        !on && "opacity-40",
                      )}
                    >
                      <button
                        type="button"
                        aria-label={`Une fois de moins ${t.name}`}
                        disabled={!on}
                        onClick={() => setTimes(t.id, times - 1)}
                        className="rounded-full border border-border p-1.5 text-muted"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-9 text-center text-sm font-medium tabular-nums">
                        ×{times}
                      </span>
                      <button
                        type="button"
                        aria-label={`Une fois de plus ${t.name}`}
                        disabled={!on || times >= MAX_TIMES}
                        onClick={() => setTimes(t.id, times + 1)}
                        className="rounded-full border border-border p-1.5 text-muted disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <GoalMeter sessions={sessions} goal={weeklyGoal} />
          </section>

          <section className="mt-6">
            <h2 className="text-sm font-medium text-muted">
              Séries par muscle / semaine
            </h2>
            <MuscleBars shown={shown} scale={scale} />
          </section>

          {balance.length > 0 && (
            <section className="mt-6">
              <h2 className="text-sm font-medium text-muted">Équilibre</h2>
              <BalanceList balance={balance} />
            </section>
          )}

          <section className="mt-6">
            <h2 className="text-sm font-medium text-muted">
              Durée estimée par séance
            </h2>
            <ul className="mt-2 space-y-1.5 text-sm">
              {templates
                .filter((t) => (plan[t.id] ?? 0) > 0)
                .map((t) => (
                  <li key={t.id} className="flex justify-between gap-3">
                    <span className="truncate">{t.name}</span>
                    <span className="font-medium tabular-nums">
                      ≈ {formatMinutes(sessionMinutes(t, restSeconds))}
                    </span>
                  </li>
                ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
