import { WorkoutsScreen } from "@/components/workouts/WorkoutsScreen";

// A client shell: the lists are read from IndexedDB (src/lib/offline), so the
// HTML holds no user data and a cached copy works offline.
export default function WorkoutsPage() {
  return <WorkoutsScreen />;
}
