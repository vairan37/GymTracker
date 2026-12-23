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
import { planPatch } from "../SetPlanControls";
import type { WorkoutExerciseItem } from "../WorkoutEditor";
import { DurationField } from "@/components/ui/DurationField";
import {
  HOLD_DEFAULT_SEC,
  parseTrackMode,
  TRACK_MODE_LABELS,
  TRACK_MODES,
  trackModePatch,
} from "@/lib/trackMode";

const NUM =
  "w-12 rounded-[9px] bg-panel px-2 py-1 text-center font-heading font-bold";

function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <span
      role="group"
      aria-label={label}
      className="inline-flex rounded-[9px] bg-panel p-0.5 text-[11px] font-semibold"
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "rounded-[7px] px-2 py-1",
            o.value === value
              ? "bg-accent text-accent-foreground"
              : "text-muted",
          )}
        >
          {o.label}
        </button>
      ))}
    </span>
  );
}

/** The set plan on one wrapping line: sets, Normale | Dégressive, and the drop settings. */
export function InlineSetPlan({
  item,
  onPlanChange,
}: {
  item: WorkoutExerciseItem;
  onPlanChange: (id: string, patch: Partial<SetPlan>) => void;
}) {
  const type = parseSetType(item.plannedSetType);
  const mode = parseTrackMode(item.trackMode);
  const change = (patch: Partial<SetPlan>) => onPlanChange(item.id, patch);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted">
      <Segmented
        label="Saisie"
        options={TRACK_MODES.map((m) => ({
          value: m,
          label: TRACK_MODE_LABELS[m],
        }))}
        value={mode}
        onChange={(m) =>
          m !== mode && change(trackModePatch(item, item.exercise, m))
        }
      />
      <label className="flex items-center gap-1.5">
        Séries
        <input
          type="number"
          min={1}
          max={20}
          value={item.plannedSets}
          onChange={(e) => change(planPatch.sets(e.target.value))}
          className={NUM}
        />
      </label>
      {mode === "duration" ? (
        <label className="flex items-center gap-1.5">
          Durée
          <DurationField
            value={item.plannedDurationSec ?? HOLD_DEFAULT_SEC}
            onChange={(sec) => change({ plannedDurationSec: sec })}
            className="w-16 rounded-[9px] bg-panel px-2 py-1 text-center font-heading font-bold"
          />
        </label>
      ) : (
        <>
          <Segmented
            label="Type de séries"
            options={SET_TYPES.map((t) => ({
              value: t,
              label: SET_TYPE_LABELS[t],
            }))}
            value={type}
            onChange={(t) => change({ plannedSetType: t })}
          />
          {type === "drop" && (
            <>
              <label className="flex items-center gap-1.5">
                Paliers
                <input
                  type="number"
                  min={MIN_DROP_STEPS}
                  max={MAX_DROP_STEPS}
                  value={item.dropSteps}
                  onChange={(e) => change(planPatch.dropSteps(e.target.value))}
                  className={NUM}
                />
              </label>
              <label className="flex items-center gap-1.5">
                Baisse
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={item.dropAmount}
                  onChange={(e) => change(planPatch.dropAmount(e.target.value))}
                  className={NUM}
                />
              </label>
              <Segmented
                label="Unité de la baisse"
                options={
                  [
                    { value: "percent", label: "%" },
                    { value: "kg", label: "kg" },
                  ] as const
                }
                value={item.dropUnit}
                onChange={(u) => change({ dropUnit: u })}
              />
              <Segmented
                label="Séries touchées"
                options={
                  [
                    { value: "last", label: "dernière" },
                    { value: "all", label: "toutes" },
                  ] as const
                }
                value={item.dropScope}
                onChange={(sc) => change({ dropScope: sc })}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
