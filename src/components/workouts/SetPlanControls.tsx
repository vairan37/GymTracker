"use client";

import clsx from "clsx";
import {
  MAX_DROP_STEPS,
  MAX_PLANNED_SETS,
  maxDropAmount,
  MIN_DROP_STEPS,
  parseSetType,
  SET_TYPE_LABELS,
  SET_TYPES,
  type SetPlan,
} from "@/lib/sets";
import type { WorkoutExerciseItem } from "./WorkoutEditor";
import { DistanceField } from "@/components/ui/DistanceField";
import { DurationField } from "@/components/ui/DurationField";
import { NumberField } from "@/components/ui/NumberField";
import {
  DISTANCE_DEFAULT_KM,
  HOLD_DEFAULT_SEC,
  parseTrackMode,
  TRACK_MODE_LABELS,
  TRACK_MODES,
  trackModePatch,
} from "@/lib/trackMode";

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
        // Tighter chips: the three fit on one line on a phone.
        className="mt-1 flex flex-wrap items-center gap-1 [&>button]:px-2"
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
        <NumberField
          min={1}
          max={MAX_PLANNED_SETS}
          value={item.plannedSets}
          onChange={(n) => onPlanChange(item.id, { plannedSets: n })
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
      ) : mode === "distance" ? (
        <div className="mt-2 flex items-center gap-2">
          <label htmlFor={`distance-${item.id}`} className="text-sm text-muted">
            Distance
          </label>
          <DistanceField
            id={`distance-${item.id}`}
            value={item.plannedDistanceKm ?? DISTANCE_DEFAULT_KM}
            onChange={(km) => onPlanChange(item.id, { plannedDistanceKm: km })}
            className="w-20 rounded-md border border-border bg-background px-2 py-1 text-center"
          />
          <span className="text-sm text-muted">km</span>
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
                <NumberField
                  id={`drop-steps-${item.id}`}
                  min={MIN_DROP_STEPS}
                  max={MAX_DROP_STEPS}
                  value={item.dropSteps}
                  onChange={(n) => onPlanChange(item.id, { dropSteps: n })
                  }
                  className="w-12 rounded-md border border-border bg-background px-2 py-1 text-center text-foreground"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor={`drop-amount-${item.id}`}>
                  Baisse par palier
                </label>
                <NumberField
                  id={`drop-amount-${item.id}`}
                  min={0}
                  max={maxDropAmount(item.dropUnit)}
                  decimals={2}
                  value={item.dropAmount}
                  onChange={(n) => onPlanChange(item.id, { dropAmount: n })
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
