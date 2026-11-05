"use client";

import { useEffect, useState } from "react";
import clsx from "clsx";
import { disablePush, enablePush, getPushState, pushDiagnostic, type PushState } from "@/lib/push";

const HINTS: Partial<Record<PushState, string>> = {
  "needs-install": "Sur iPhone, ajoute d'abord l'app à l'écran d'accueil (Partager → Sur l'écran d'accueil), puis ouvre-la depuis l'icône.",
  denied: "Notifications bloquées : autorise-les pour GymTracker dans les réglages du téléphone ou du navigateur.",
  unsupported: "Pas disponible sur ce navigateur.",
};

/** "Notification de fin de repos": subscribes this device to Web Push. */
export function RestPushToggle() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    getPushState()
      .then((s) => alive && setState(s))
      .catch(() => alive && setState("unsupported"));
    return () => {
      alive = false;
    };
  }, []);

  async function toggle() {
    if (busy || (state !== "on" && state !== "off")) return;
    setBusy(true);
    try {
      setState(state === "on" ? await disablePush() : await enablePush());
    } catch (err) {
      console.error("Notification de fin de repos", err);
      setState(await getPushState().catch(() => "unsupported" as const));
    } finally {
      setBusy(false);
    }
  }

  const on = state === "on";
  const usable = state === "on" || state === "off";
  const hint = state ? HINTS[state] : undefined;
  const detail = state === "unsupported" && pushDiagnostic ? ` (${pushDiagnostic})` : "";

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <span className="text-sm font-semibold">Notification de fin de repos</span>
          <p className="mt-0.5 text-xs text-muted">
            Prévient quand le chrono est fini, même écran éteint ou dans une autre app. Réglé pour cet appareil.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Notification de fin de repos"
          disabled={!usable || busy}
          onClick={toggle}
          className={clsx(
            "relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-40",
            on ? "bg-accent" : "bg-border"
          )}
        >
          <span
            className={clsx(
              "absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform",
              on && "translate-x-5"
            )}
          />
        </button>
      </div>
      {hint && (
        <p className="mt-1.5 text-xs text-muted">
          {hint}
          {detail}
        </p>
      )}
    </div>
  );
}
