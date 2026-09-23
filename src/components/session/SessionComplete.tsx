"use client";

import { useEffect, useRef } from "react";
import { Check } from "lucide-react";

const PARTICLES = 12;

/** Brief full-screen "well done" beat shown before leaving a finished session. Tap to skip. */
export function SessionComplete({
  totalSets,
  exercisesDone,
  onDone,
}: {
  totalSets: number;
  exercisesDone: number;
  onDone: () => void;
}) {
  // Tap and timeout can both fire; only leave once.
  const left = useRef(false);
  function finish() {
    if (left.current) return;
    left.current = true;
    onDone();
  }

  useEffect(() => {
    const t = setTimeout(finish, 1600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <button
      type="button"
      onClick={finish}
      aria-label="Séance terminée, continuer"
      className="animate-celebrate-backdrop fixed inset-0 z-[80] flex flex-col items-center justify-center bg-background/95 backdrop-blur-sm"
    >
      <div className="relative flex h-24 w-24 items-center justify-center">
        <span className="animate-celebrate-ring absolute inset-0 rounded-full border-2 border-accent" />
        {Array.from({ length: PARTICLES }, (_, i) => (
          <span
            key={i}
            className="animate-celebrate-particle absolute left-1/2 top-1/2 -ml-1 -mt-1 h-2 w-2 rounded-full"
            style={
              {
                "--angle": `${(360 / PARTICLES) * i}deg`,
                "--dist": `${i % 2 ? -76 : -100}px`,
                background: i % 3 === 0 ? "var(--accent-200)" : "var(--accent)",
              } as React.CSSProperties
            }
          />
        ))}
        <span className="animate-celebrate-badge flex h-24 w-24 items-center justify-center rounded-full bg-accent text-accent-foreground shadow-lg">
          <Check className="h-12 w-12" strokeWidth={3} />
        </span>
      </div>
      <p className="animate-celebrate-text mt-6 text-xl font-heading font-bold">Séance terminée</p>
      <p className="animate-celebrate-text mt-1 text-sm text-muted">
        {exercisesDone} exercice{exercisesDone > 1 ? "s" : ""} · {totalSets} série
        {totalSets > 1 ? "s" : ""}
      </p>
    </button>
  );
}
