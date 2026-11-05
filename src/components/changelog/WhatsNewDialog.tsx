"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { CURRENT_VERSION, entriesSince, shouldAnnounce, type ChangelogEntry } from "@/lib/changelog";
import { ChangelogList } from "./ChangelogList";

const STORAGE_KEY = "gymtracker:lastSeenVersion";

function readLastSeen(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeLastSeen(version: string) {
  try {
    localStorage.setItem(STORAGE_KEY, version);
  } catch {
    // Stockage indisponible (navigation privée) : la popup reviendra, sans gravité.
  }
}

/**
 * « Nouveautés » à l'ouverture de l'app, après une mise à jour mineure ou
 * majeure. La dernière version vue est gardée sur l'appareil.
 */
export function WhatsNewDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  const [entries, setEntries] = useState<ChangelogEntry[] | null>(null);

  useEffect(() => {
    const lastSeen = readLastSeen();
    if (lastSeen && shouldAnnounce(lastSeen)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage n'existe qu'au client
      setEntries(entriesSince(lastSeen));
    } else {
      writeLastSeen(CURRENT_VERSION);
    }
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (entries && dialog && !dialog.open) dialog.showModal();
  }, [entries]);

  function close() {
    writeLastSeen(CURRENT_VERSION);
    ref.current?.close();
    setEntries(null);
  }

  if (!entries) return null;

  return (
    <dialog
      ref={ref}
      onClose={close}
      onClick={(e) => e.target === e.currentTarget && close()}
      aria-labelledby="whats-new-title"
      className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-lg bg-background p-0 text-foreground shadow-xl backdrop:bg-black/50"
    >
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <div>
            <h2 id="whats-new-title" className="text-lg font-heading font-bold">
              Nouveautés
            </h2>
            <p className="text-xs text-muted">GymTracker v{CURRENT_VERSION}</p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Fermer"
            className="shrink-0 rounded-full border border-border p-2 text-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-4">
          <ChangelogList entries={entries} />
        </div>
        <div className="border-t border-border px-4 py-3">
          <button
            type="button"
            onClick={close}
            className="w-full rounded-btn bg-accent py-2.5 text-sm font-semibold text-accent-foreground"
          >
            C&apos;est noté
          </button>
        </div>
      </div>
    </dialog>
  );
}
