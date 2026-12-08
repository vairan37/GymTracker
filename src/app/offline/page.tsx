import { WifiOff } from "lucide-react";

export default function OfflinePage() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center justify-center px-4 pt-24 text-center">
      <WifiOff className="h-10 w-10 text-muted" />
      <h1 className="mt-4 text-xl font-semibold">Page indisponible hors ligne</h1>
      <p className="mt-2 text-muted">
        Cette page demande une connexion. Tes séances, la séance en cours et
        tes stats restent accessibles hors ligne.
      </p>
      {/* A full page load on purpose: offline, the service worker serves the cached page. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/workouts" className="mt-4 underline">
        Aller aux séances
      </a>
    </div>
  );
}
