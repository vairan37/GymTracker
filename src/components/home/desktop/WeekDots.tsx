import clsx from "clsx";
import type { WeekStripDay } from "@/lib/dates";

const INITIALS = ["L", "M", "M", "J", "V", "S", "D"];

/** This week, Monday to Sunday: days with a session ringed, today filled; then the goal progress. */
export function WeekDots({ days, done, goal }: { days: WeekStripDay[]; done: number; goal: number }) {
  return (
    <div className="mt-1 flex items-center gap-1.5">
      {days.map((d, i) => (
        <span
          key={d.key}
          title={d.has ? "Séance ce jour-là" : undefined}
          className={clsx(
            "flex h-[22px] w-[22px] items-center justify-center rounded-full text-[10px] font-bold",
            d.isToday ? "bg-accent text-accent-foreground" : d.has ? "border-[1.5px] border-accent text-accent" : "bg-panel text-muted"
          )}
        >
          {INITIALS[i]}
        </span>
      ))}
      <span className="ml-2 whitespace-nowrap text-[13px] text-muted">
        {done} / {goal} cette semaine
      </span>
    </div>
  );
}
