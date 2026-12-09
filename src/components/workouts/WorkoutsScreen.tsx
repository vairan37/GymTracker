"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { WorkoutsView, type WorkoutListItem } from "./WorkoutsView";
import { WorkoutsDesk } from "./desktop/WorkoutsDesk";
import { hasSynced, readPrefs, readWorkouts, type ListWorkout } from "@/lib/offline/queries";
import { FirstSyncNotice } from "@/components/system/FirstSyncNotice";
import { formatDaysAgoShort, formatParisDate } from "@/lib/dates";
import { lastDoneByTemplate, templateMuscles, toSimTemplate } from "@/lib/templates";
import { sessionMinutes } from "@/lib/stats";
import { formatDayDate } from "@/components/stats/format";

function formatDate(date: Date | null) {
  if (!date) return null;
  return formatParisDate(date, { day: "numeric", month: "short", year: "numeric" });
}

/** Templates in the order set in edit mode (ties: newest first); sessions newest first. */
function byListOrder(a: ListWorkout, b: ListWorkout) {
  if (a.isTemplate !== b.isTemplate) return a.isTemplate ? -1 : 1;
  if (a.isTemplate && a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
  return b.createdAt.getTime() - a.createdAt.getTime();
}

/** The "Séances" page, read from IndexedDB (offline included). */
export function WorkoutsScreen() {
  const data = useLiveQuery(async () => ({
    workouts: await readWorkouts(),
    prefs: await readPrefs(),
    synced: await hasSynced(),
  }));
  if (!data) return null;
  if (!data.synced) return <FirstSyncNotice />;

  const workouts = [...data.workouts].sort(byListOrder);
  const item = (w: ListWorkout): WorkoutListItem => ({
    id: w.id,
    name: w.name,
    date: w.isTemplate ? null : formatDate(w.date),
    exercises: w.exercises.length,
  });
  const templates = workouts.filter((w) => w.isTemplate);
  const sessions = workouts.filter((w) => !w.isTemplate);

  // Desktop only (the block is hidden below lg).
  const now = new Date();
  const lastDone = lastDoneByTemplate(sessions);
  const deskTemplates = templates.map((t) => ({
    id: t.id,
    name: t.name,
    muscles: templateMuscles(t.exercises.map((e) => e.exercise)),
    exercises: t.exercises.length,
    minutes: sessionMinutes(toSimTemplate(t), data.prefs.restSeconds),
    lastDone: formatDaysAgoShort(lastDone.get(t.id), now),
  }));
  const deskSessions = sessions.map((s) => ({
    id: s.id,
    name: s.name,
    day: formatDayDate(s.date ?? s.createdAt),
    exercises: s.exercises.length,
  }));

  return (
    <>
      <div className="lg:hidden">
        <WorkoutsView templates={templates.map(item)} sessions={sessions.map(item)} />
      </div>
      <div className="hidden lg:block">
        <WorkoutsDesk templates={deskTemplates} sessions={deskSessions} />
      </div>
    </>
  );
}
