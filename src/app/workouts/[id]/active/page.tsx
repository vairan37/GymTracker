import { ActiveSessionScreen } from "@/components/session/ActiveSessionScreen";

// A client shell: the session is read from IndexedDB (src/lib/offline), so the
// HTML holds no workout data (only the account's theme) and a cached copy works offline for any session.
export default function ActiveSessionPage() {
  return <ActiveSessionScreen />;
}
