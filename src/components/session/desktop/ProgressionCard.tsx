import clsx from "clsx";
import { DeskCard } from "@/components/desktop/DeskCard";
import { progressionBars } from "@/lib/deskSession";
import type { LiftPoint } from "@/lib/stats";

/** Desktop live session, right column: estimated 1RM over the last sessions. */
export function ProgressionCard({ history }: { history: LiftPoint[] }) {
  const bars = progressionBars(history);
  if (bars.length === 0) return null;
  return (
    <DeskCard title="Progression" aside={`1RM, ${bars.length} séance${bars.length > 1 ? "s" : ""}`} className="flex flex-col">
      <div className="mt-auto flex h-[60px] items-end gap-1.5 pt-3">
        {bars.map((h, i) => (
          <i
            key={i}
            className={clsx("flex-1 rounded-t", i === bars.length - 1 ? "bg-accent" : "bg-accent-100")}
            style={{ height: `${Math.max(8, h * 100)}%` }}
          />
        ))}
      </div>
    </DeskCard>
  );
}
