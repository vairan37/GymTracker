import Image from "next/image";
import Link from "next/link";
import type { ExerciseSummary } from "@/lib/types";

export function ExerciseCard({ exercise }: { exercise: ExerciseSummary }) {
  return (
    <Link
      href={`/exercises/${exercise.id}`}
      className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3 active:scale-[0.98] transition-transform"
    >
      <Image
        src={exercise.image}
        alt=""
        width={56}
        height={56}
        className="h-14 w-14 shrink-0 rounded-lg object-cover bg-background"
        unoptimized
      />
      <div className="min-w-0">
        <p className="truncate font-medium">{exercise.name}</p>
        <p className="truncate text-sm text-muted">
          {exercise.target} · {exercise.equipment}
        </p>
      </div>
    </Link>
  );
}
