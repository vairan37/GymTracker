"use client";

import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { DeskCard } from "@/components/desktop/DeskCard";
import { SetLogger, type FooterSecondary } from "../SetLogger";
import type { ActiveSessionData } from "../ActiveSession";
import { SessionExerciseList } from "./SessionExerciseList";
import { RestCard } from "./RestCard";
import { LastTimeCard } from "./LastTimeCard";
import { ProgressionCard } from "./ProgressionCard";
import { SyncIndicator } from "@/components/system/SyncIndicator";

/**
 * Desktop live session: a logging station in three columns. Layout only:
 * every piece of state stays in ActiveSession, shared with the phone view.
 */
export function ActiveSessionDesk({
  workout,
  selected,
  onSelect,
  doneByExercise,
  totalSets,
  minutes,
  footerSecondary,
  onEnd,
  onLeave,
  userBodyWeightKg,
  userWeightStepKg,
  userRestSeconds,
  onReplaced,
  keyboard,
}: {
  workout: ActiveSessionData;
  selected: number;
  onSelect: (index: number) => void;
  doneByExercise: Record<string, number>;
  totalSets: number;
  /** Minutes since the first logged set; null before it. */
  minutes: number | null;
  footerSecondary?: FooterSecondary;
  onEnd: () => void;
  onLeave: () => void;
  userBodyWeightKg: number | null;
  userWeightStepKg: number;
  userRestSeconds: number;
  onReplaced: (workoutExerciseId: string) => void;
  /** False while the end-of-session screen shows: Enter must not log into an ended session. */
  keyboard: boolean;
}) {
  const current = workout.exercises[selected];
  const subtitle = ["En cours", minutes != null && `${minutes} min`, `${totalSets} série${totalSets > 1 ? "s" : ""}`]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex min-h-[calc(100dvh-2rem)] flex-col gap-4">
      <DesktopTopBar
        title={workout.name}
        subtitle={subtitle}
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={onLeave}
              className="rounded-xl bg-panel px-4 py-2.5 text-[13px] font-semibold hover:bg-surface"
            >
              Quitter
            </button>
            <button
              onClick={onEnd}
              className="rounded-xl bg-accent px-4 py-2.5 text-[13px] font-semibold text-accent-foreground"
            >
              Terminer la séance
            </button>
          </div>
        }
      />
      <SyncIndicator inSession />
      <div className="grid flex-1 grid-cols-[260px_minmax(0,1fr)] gap-4 xl:grid-cols-[300px_minmax(0,1fr)_300px] 2xl:grid-cols-[340px_minmax(0,1fr)_340px]">
        <SessionExerciseList
          items={workout.exercises}
          doneByExercise={doneByExercise}
          selected={selected}
          onSelect={onSelect}
        />
        <DeskCard className="flex flex-col">
          {current ? (
            <SetLogger
              variant="desk"
              keyboard={keyboard}
              workoutId={workout.id}
              item={current}
              footerSecondary={footerSecondary}
              userBodyWeightKg={userBodyWeightKg}
              userWeightStepKg={userWeightStepKg}
              userRestSeconds={userRestSeconds}
              sessionExerciseIds={workout.exercises.map((it) => it.exercise.id)}
              onReplaced={onReplaced}
            />
          ) : (
            <p className="m-auto text-center text-muted">Aucun exercice dans cette séance.</p>
          )}
        </DeskCard>
        {/* Below 1280 px the right column becomes a row under the two others. */}
        <div className="col-span-2 grid grid-cols-3 gap-4 xl:col-span-1 xl:flex xl:flex-col">
          <RestCard restSeconds={userRestSeconds} />
          {/* Fills the column so its cards reach the bottom of the row. */}
          {current && <LastTimeCard history={current.lastTime} className="xl:flex-1" />}
          {current && <ProgressionCard history={current.liftHistory} />}
        </div>
      </div>
    </div>
  );
}
