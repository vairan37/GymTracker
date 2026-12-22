"use client";

import clsx from "clsx";
import {
  MAX_DROP_STEPS,
  MIN_DROP_STEPS,
  parseSetType,
  SET_TYPE_LABELS,
  SET_TYPES,
  type SetPlan,
} from "@/lib/sets";
import type { WorkoutExerciseItem } from "./WorkoutEditor";
import { DurationField } from "@/components/ui/DurationField";
import {
  HOLD_DEFAULT_SEC,
  parseTrackMode,
  TRACK_MODE_LABELS,
  TRACK_MODES,
  trackModePatch,
} from "@/lib/trackMode";

/** Patches from the raw inputs, clamped the same way by every editor. */
export const planPatch = {
  sets: (value: string): Partial<SetPlan> => ({
    plannedSets: Number(value) || 1,
  }),
  dropSteps: (value: string): Partial<SetPlan> => ({
    dropSteps: Math.min(
      MAX_DROP_STEPS,
      Math.max(MIN_DROP_STEPS, Number(value) || MIN_DROP_STEPS),
    ),
  }),
  dropAmount: (value: string): Partial<SetPlan> => ({
    dropAmount: Math.max(0, Number(value) || 0),
  }),
};

/** An exercise's planned sets: count, normal or drop sets, and the drop settings. */
export function SetPlanControls({
  item,
  onPlanChange,
}: {
  item: WorkoutExerciseItem;
  onPlanChange: (id: string, patch: Partial<SetPlan>) => void;
}) {
  const mode = parseTrackMode(item.trackMode);
  return (
    <>
      <div
        className="mt-1 flex flex-wrap items-center gap-1.5"
        role="group"
        aria-label="Saisie"
      >
        {TRACK_MODES.map((m) => (
          <Chip
            key={m}
            active={mode === m}
            onClick={() =>
              mode !== m &&
              onPlanChange(item.id, trackModePatch(item, item.exercise, m))
            }
          >
            {TRACK_MODE_LABELS[m]}
          </Chip>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <label className="text-sm text-muted">Séries prévues</label>
        <input
          type="number"
          min={1}
          max={20}
          value={item.plannedSets}
          onChange={(e) =>
            onPlanChange(item.id, planPatch.sets(e.target.value))
          }
          className="w-14 rounded-md border border-border bg-background px-2 py-1 text-center"
        />
      </div>
      {mode === "duration" ? (
        <div className="mt-2 flex items-center gap-2">
          <label htmlFor={`duration-${item.id}`} className="text-sm text-muted">
            Durée par série
          </label>
          <DurationField
            id={`duration-${item.id}`}
            value={item.plannedDurationSec ?? HOLD_DEFAULT_SEC}
            onChange={(sec) =>
              onPlanChange(item.id, { plannedDurationSec: sec })
            }
            className="w-20 rounded-md border border-border bg-background px-2 py-1 text-center"
          />
        </div>
      ) : (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {SET_TYPES.map((type) => (
              <Chip
                key={type}
                active={parseSetType(item.plannedSetType) === type}
                onClick={() => onPlanChange(item.id, { plannedSetType: type })}
              >
                {SET_TYPE_LABELS[type]}
              </Chip>
            ))}
          </div>
          {parseSetType(item.plannedSetType) === "drop" && (
            <div className="mt-2 space-y-2 text-sm text-muted">
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor={`drop-steps-${item.id}`}>Paliers</label>
                <input
                  id={`drop-steps-${item.id}`}
                  type="number"
                  min={MIN_DROP_STEPS}
                  max={MAX_DROP_STEPS}
                  value={item.dropSteps}
                  onChange={(e) =>
                    onPlanChange(item.id, planPatch.dropSteps(e.target.value))
                  }
                  className="w-12 rounded-md border border-border bg-background px-2 py-1 text-center text-foreground"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor={`drop-amount-${item.id}`}>
                  Baisse par palier
                </label>
                <input
                  id={`drop-amount-${item.id}`}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={item.dropAmount}
                  onChange={(e) =>
                    onPlanChange(item.id, planPatch.dropAmount(e.target.value))
                  }
                  className="w-14 rounded-md border border-border bg-background px-2 py-1 text-center text-foreground"
                />
                <Chip
                  active={item.dropUnit === "percent"}
                  onClick={() => onPlanChange(item.id, { dropUnit: "percent" })}
                >
                  %
                </Chip>
                <Chip
                  active={item.dropUnit === "kg"}
                  onClick={() => onPlanChange(item.id, { dropUnit: "kg" })}
                >
                  kg
                </Chip>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="w-full">Séries touchées</span>
                <Chip
                  active={item.dropScope === "last"}
                  onClick={() => onPlanChange(item.id, { dropScope: "last" })}
                >
                  dernière
                </Chip>
                <Chip
                  active={item.dropScope === "all"}
                  onClick={() => onPlanChange(item.id, { dropScope: "all" })}
                >
                  toutes
                </Chip>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

export function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        "rounded-pill border px-2.5 py-0.5 text-xs font-semibold",
        active
          ? "border-accent bg-accent text-accent-foreground"
          : "border-border text-muted",
      )}
    >
      {children}
    </button>
  );
}
