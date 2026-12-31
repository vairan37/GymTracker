import { formatAmount } from "@/lib/sets";
import { Fragment } from "react";
import clsx from "clsx";
import { ArrowRight } from "lucide-react";
import { DeskCard } from "@/components/desktop/DeskCard";
import { formatNumber } from "@/components/stats/format";
import type { HistorySet } from "@/lib/sessionHistory";
import { formatDurationSet } from "@/lib/trackMode";

const kg = (w: number | null) => (w == null ? "–" : formatNumber(w));

/** One side of a set: "50 kg × 8", or "50 → 40 kg × 8 → 10" for a drop set. */
function Side({ steps }: { steps: Array<{ reps: number | null; weight: number | null }> }) {
  return (
    <>
      {steps.map((s, i) => (
        <Fragment key={i}>
          {i > 0 && <ArrowRight className="mx-1 inline h-3 w-3 text-muted" />}
          {kg(s.weight)}
        </Fragment>
      ))}{" "}
      kg ×{" "}
      {steps.map((s, i) => (
        <Fragment key={i}>
          {i > 0 && <ArrowRight className="mx-1 inline h-3 w-3 text-muted" />}
          {formatAmount(s.reps)}
        </Fragment>
      ))}
    </>
  );
}

/** Desktop live session, right column: how the exercise went last time. */
export function LastTimeCard({ history, className }: { history: HistorySet[]; className?: string }) {
  return (
    <DeskCard title="La dernière fois" className={clsx("flex flex-col gap-2", className)}>
      {history.length === 0 ? (
        <p className="mt-2 text-[13px] text-muted">Jamais fait</p>
      ) : (
        <ul className="mt-1 text-[13px]">
          {history.map((set) => (
            <li
              key={set.setNumber}
              className="flex items-center gap-3 whitespace-nowrap border-t border-border py-2 first:border-t-0"
            >
              <span className="w-4 font-mono font-bold">{set.setNumber}</span>
              <span className="min-w-0 truncate tabular-nums">
                {set.durationSec != null ? (
                  formatDurationSet({ durationSec: set.durationSec, distanceKm: set.distanceKm ?? null })
                ) : (
                  <Side steps={set.steps} />
                )}
                {set.durationSec == null && set.unilateral && (
                  <>
                    {" / "}
                    <Side steps={set.steps.map((s) => ({ reps: s.repsRight, weight: s.weightRight }))} />
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </DeskCard>
  );
}
