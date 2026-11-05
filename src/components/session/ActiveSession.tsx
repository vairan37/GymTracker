"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { localDb } from "@/lib/offline/db";
import { groupSets, type SetType } from "@/lib/sets";
import { seedFromServer, flushQueue } from "@/lib/offline/sync";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import { useToast } from "@/components/system/ToastProvider";
import { SetLogger } from "./SetLogger";
import { SessionComplete } from "./SessionComplete";
import { stopRest } from "@/lib/restTimer";
import type { WorkoutExerciseItem } from "@/components/workouts/WorkoutEditor";
import type { HistorySet } from "@/lib/server/lastSets";

/**
 * An exercise of the running session, with its sets the last time it was
 * done elsewhere — loaded once with the page, kept in memory for prefill.
 */
export type SessionExerciseItem = WorkoutExerciseItem & { lastTime: HistorySet[] };

export type ActiveSessionData = {
  id: string;
  name: string;
  exercises: SessionExerciseItem[];
};

type ServerSetLog = {
  clientId: string;
  workoutExerciseId: string;
  setNumber: number;
  setType: SetType;
  dropIndex: number;
  unilateral: boolean;
  reps: number | null;
  weight: number | null;
  repsRight: number | null;
  weightRight: number | null;
  rpe: number | null;
  note: string | null;
  createdAt: string;
};

export function ActiveSession({
  workout,
  serverSetLogs,
  userBodyWeightKg,
  userWeightStepKg,
  userRestSeconds,
}: {
  workout: ActiveSessionData;
  serverSetLogs: ServerSetLog[];
  userBodyWeightKg: number | null;
  userWeightStepKg: number;
  /** Rest timer after each logged set, in seconds; 0 = off. */
  userRestSeconds: number;
}) {
  const online = useOnlineStatus();
  const showToast = useToast();
  const router = useRouter();
  const [selected, setSelected] = useState(0);
  const [seeded, setSeeded] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const [composerHeight, setComposerHeight] = useState<number | null>(null);

  useEffect(() => {
    seedFromServer(workout.id, serverSetLogs).finally(() => setSeeded(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workout.id]);

  const pendingCount = useLiveQuery(
    async () =>
      groupSets(
        await localDb.setLogs
          .filter((l) => l.workoutId === workout.id && l.syncedAt === null)
          .toArray()
      ).length,
    [workout.id]
  );

  // Sets done per exercise: a drop set counts once, however many steps it has.
  const doneByExercise = useLiveQuery(async () => {
    const rows = await localDb.setLogs
      .where("workoutId")
      .equals(workout.id)
      .filter((l) => !l.deleted)
      .toArray();
    const counts: Record<string, number> = {};
    for (const g of groupSets(rows)) counts[g.workoutExerciseId] = (counts[g.workoutExerciseId] ?? 0) + 1;
    return counts;
  }, [workout.id]);

  const leaveSession = useCallback(() => {
    stopRest();
    showToast("Séance enregistrée");
    router.push("/workouts");
  }, [showToast, router]);

  if (!seeded) {
    return <p className="p-6 text-center text-muted">Chargement de la séance...</p>;
  }

  const current = workout.exercises[selected];

  const totalSets = Object.values(doneByExercise ?? {}).reduce((a, b) => a + b, 0);
  const exercisesDone = workout.exercises.filter((it) => (doneByExercise?.[it.id] ?? 0) > 0).length;

  // Only celebrate if something was actually logged; an empty session just leaves.
  function endSession() {
    if (totalSets > 0) setCelebrating(true);
    else leaveSession();
  }

  // Contextual footer button next to "Valider": once the current exercise's
  // sets are all logged, offer the natural next step instead of leaving the
  // lifter to find the small prev/next links above.
  let footerSecondary: { label: string; onClick: () => void; primary?: boolean } | undefined;
  if (current) {
    const currentDone = (doneByExercise?.[current.id] ?? 0) >= current.plannedSets;
    const firstIncompleteIdx = workout.exercises.findIndex(
      (it) => (doneByExercise?.[it.id] ?? 0) < it.plannedSets
    );
    if (currentDone && firstIncompleteIdx === -1) {
      footerSecondary = { label: "Terminer", onClick: endSession, primary: true };
    } else if (currentDone && selected < workout.exercises.length - 1) {
      footerSecondary = { label: "Suivant →", onClick: () => setSelected((s) => s + 1) };
    } else if (currentDone && firstIncompleteIdx !== -1) {
      footerSecondary = {
        label: `Revenir à l'exo ${firstIncompleteIdx + 1}`,
        onClick: () => setSelected(firstIncompleteIdx),
      };
    }
  }

  return (
    // Bottom space = the fixed composer's measured height (it grows with drop
    // steps) plus a gap, so the last content always scrolls clear of it.
    <div
      className={clsx("mx-auto max-w-lg px-4", composerHeight == null && "pb-80")}
      style={composerHeight == null ? undefined : { paddingBottom: composerHeight + 16 }}
    >
      {celebrating && (
        <SessionComplete totalSets={totalSets} exercisesDone={exercisesDone} onDone={leaveSession} />
      )}
      <div className="flex items-center justify-between pt-4">
        <h1 className="text-lg font-heading font-bold">{workout.name}</h1>
        <button
          onClick={endSession}
          className="rounded-full border border-border px-3 py-1.5 text-sm text-muted"
        >
          Terminer
        </button>
      </div>

      {(!online || (pendingCount ?? 0) > 0) && (
        <div
          className={clsx(
            "mt-2 flex items-center justify-between rounded-lg px-3 py-2 text-sm",
            !online ? "bg-amber-500/15 text-amber-600" : "bg-accent/10 text-accent"
          )}
        >
          <span>
            {!online
              ? "Hors-ligne — tes séries restent enregistrées sur l'appareil."
              : `${pendingCount} série(s) en attente de synchronisation...`}
          </span>
          {online && (
            <button onClick={() => flushQueue()} className="underline">
              Réessayer
            </button>
          )}
        </div>
      )}

      <div className="mt-3 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {workout.exercises.map((item, i) => {
          const done = doneByExercise?.[item.id] ?? 0;
          return (
            <button
              key={item.id}
              onClick={() => setSelected(i)}
              className={clsx(
                "flex shrink-0 items-center gap-1 rounded-full border px-3 py-2 text-sm font-medium",
                i === selected
                  ? "border-accent bg-accent text-accent-foreground"
                  : "border-border bg-surface"
              )}
            >
              {done >= item.plannedSets && <Check className="h-3.5 w-3.5" />}
              {item.exercise.name}
            </button>
          );
        })}
      </div>

      {current ? (
        <div className="mt-4">
          <SetLogger
            workoutId={workout.id}
            item={current}
            footerSecondary={footerSecondary}
            userBodyWeightKg={userBodyWeightKg}
            userWeightStepKg={userWeightStepKg}
            userRestSeconds={userRestSeconds}
            onComposerResize={setComposerHeight}
          />
          <div className="mt-5 flex justify-between text-sm">
            <button
              disabled={selected === 0}
              onClick={() => setSelected((s) => s - 1)}
              className="flex items-center gap-1 text-muted disabled:opacity-30"
            >
              <ChevronLeft className="h-4 w-4" /> Exercice précédent
            </button>
            <button
              disabled={selected === workout.exercises.length - 1}
              onClick={() => setSelected((s) => s + 1)}
              className="flex items-center gap-1 text-accent font-medium disabled:opacity-30"
            >
              Exercice suivant <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-8 text-center text-muted">Aucun exercice dans cette séance.</p>
      )}
    </div>
  );
}
