import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { CustomBadge } from "@/components/exercises/CustomBadge";
import Link from "next/link";
import type { ExerciseSummary } from "@/lib/types";

export function ExerciseCard({ exercise }: { exercise: ExerciseSummary }) {
  return (
    <Link
      href={`/exercises/${exercise.id}`}
      className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3 active:scale-[0.98] transition-transform"
    >
      <ExerciseImage src={exercise.image} alt="" size={56} className="h-14 w-14 shrink-0 rounded-lg object-cover bg-background" />
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-1.5">
          <p className="truncate font-medium">{exercise.name}</p>
          {exercise.isCustom && <CustomBadge market={exercise.fromMarket} />}
        </div>
        <p className="truncate text-sm text-muted">
          {exercise.target} · {exercise.equipment}
        </p>
      </div>
    </Link>
  );
}
