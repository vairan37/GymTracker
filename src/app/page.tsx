import { HomeScreen } from "@/components/home/HomeScreen";

// A client shell: the dashboard is computed from IndexedDB (src/lib/offline),
// so the HTML holds no workout data (only the account's theme) and a cached copy works offline.
export default function HomePage() {
  return <HomeScreen />;
}
