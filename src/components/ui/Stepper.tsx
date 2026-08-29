"use client";

export function Stepper({
  label,
  value,
  onChange,
  step,
  min = 0,
  max = 999,
  unit,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step: number;
  min?: number;
  max?: number;
  unit?: string;
}) {
  function clamp(v: number) {
    return Math.min(max, Math.max(min, Math.round(v / step) * step));
  }

  return (
    <div className="flex-1">
      <p className="text-center text-xs font-medium text-muted">{label}</p>
      <div className="mt-1 flex items-center justify-center gap-1">
        <button
          type="button"
          aria-label={`Diminuer ${label}`}
          onClick={() => onChange(clamp(value - step))}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-xl active:bg-border"
        >
          −
        </button>
        <input
          type="number"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(clamp(Number(e.target.value) || 0))}
          className="w-16 rounded-lg border border-border bg-surface px-1 py-2 text-center text-lg font-semibold tabular-nums"
        />
        <button
          type="button"
          aria-label={`Augmenter ${label}`}
          onClick={() => onChange(clamp(value + step))}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-xl active:bg-border"
        >
          +
        </button>
      </div>
      {unit && <p className="mt-0.5 text-center text-[11px] text-muted">{unit}</p>}
    </div>
  );
}
