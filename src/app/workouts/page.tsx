import { requirePageUserId } from "@/lib/session";
import { WorkoutsScreen } from "@/components/workouts/WorkoutsScreen";

// A client shell: the lists are read from IndexedDB (src/lib/offline), so the
// HTML holds no workout data (only the account's theme) and a cached copy works offline.
export default async function WorkoutsPage() {
  await requirePageUserId();
  return <WorkoutsScreen />;
}
