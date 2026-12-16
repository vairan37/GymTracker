"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { readActiveSession } from "@/lib/offline/queries";
import { ActiveSession } from "./ActiveSession";
import { clearActiveSession } from "@/lib/resumeSession";

/**
 * /workouts/[id]/active, rendered on the device from IndexedDB. The id comes
 * from the address bar, not from the server: offline, the service worker
 * serves one cached copy of this page for every session (src/sw.ts).
 */
export function ActiveSessionScreen() {
  const pathname = usePathname();
  const workoutId = decodeURIComponent(/^\/workouts\/([^/]+)\/active/.exec(pathname)?.[1] ?? "");
  const load = useLiveQuery(() => readActiveSession(workoutId), [workoutId]);
  const missing = load?.status === "missing";
  // Gone (deleted elsewhere): no island link or relaunch to it any more.
  useEffect(() => {
    if (missing) clearActiveSession();
  }, [missing]);

  if (!load || load.status === "loading") {
    return <p className="p-6 text-center text-muted">Chargement de la séance...</p>;
  }
  if (load.status === "missing") {
    return (
      <div className="p-6 text-center">
        <p className="text-muted">Cette séance n&apos;existe plus.</p>
        <Link href="/workouts" className="mt-3 inline-block underline">
          Retour aux séances
        </Link>
      </div>
    );
  }
  return (
    <ActiveSession
      key={workoutId}
      workout={load.workout}
      userBodyWeightKg={load.prefs.bodyWeightKg}
      userWeightStepKg={load.prefs.weightStepKg}
      userRestSeconds={load.prefs.restSeconds}
    />
  );
}
