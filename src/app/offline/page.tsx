import { WifiOff } from "lucide-react";

export default function OfflinePage() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center justify-center px-4 pt-24 text-center">
      <WifiOff className="h-10 w-10 text-muted" />
      <h1 className="mt-4 text-xl font-semibold">Page indisponible hors-ligne</h1>
      <p className="mt-2 text-muted">
        Cette page n&apos;a pas encore été visitée avec une connexion. Les
        séances déjà ouvertes et ton log en cours restent accessibles.
      </p>
    </div>
  );
}
