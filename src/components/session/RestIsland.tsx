"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Timer } from "lucide-react";
import {
  REST_ADJUST_MS,
  adjustRest,
  formatRest,
  progress,
  remainingMs,
  stopRest,
  useRestTimer,
} from "@/lib/restTimer";

/** How long "Repos terminé" stays up before the island goes away. */
const DONE_LINGER_MS = 4000;

function Ring({ value, size, stroke }: { value: number; size: number; stroke: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.25} strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * value}
      />
    </svg>
  );
}

/**
 * Rest countdown as a black pill at the top centre, in the spirit of a
 * "dynamic island": compact while counting, tap to expand into -15 s /
 * +15 s / Passer. Lives in the root layout so it follows the lifter across
 * pages.
 */
export function RestIsland() {
  const timer = useRestTimer();
  const pathname = usePathname();
  const [now, setNow] = useState(() => Date.now());
  const [expanded, setExpanded] = useState(false);
  const notifiedFor = useRef<number | null>(null);

  // Tick while a timer exists; the remaining time comes from the clock.
  useEffect(() => {
    if (!timer) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [timer]);

  const remaining = timer ? remainingMs(timer, now) : 0;
  const done = !!timer && remaining === 0;

  // Over: buzz once, linger a moment, then go away.
  useEffect(() => {
    if (!timer || !done) return;
    if (notifiedFor.current !== timer.endAt) {
      notifiedFor.current = timer.endAt;
      try {
        navigator.vibrate?.([200, 100, 200]);
      } catch {
        // Not supported (iOS Safari): the visual cue is enough.
      }
    }
    const wait = Math.max(0, timer.endAt + DONE_LINGER_MS - Date.now());
    const id = setTimeout(() => {
      stopRest();
      setExpanded(false);
    }, wait);
    return () => clearTimeout(id);
  }, [timer, done]);

  if (!timer) return null;

  const value = progress(timer, now);
  // Off the session page: offer the way back to it.
  const backHref = timer.href && pathname !== timer.href ? timer.href : null;
  const label = done ? "Repos terminé" : `Repos : ${formatRest(remaining)} restantes`;

  return (
    <>
    {expanded && (
      // Invisible full-screen catcher: a tap anywhere collapses the island
      // and is swallowed, so it can't also hit "Valider" or a stepper below.
      <div
        aria-hidden
        className="fixed inset-0 z-[55]"
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => setExpanded(false)}
      />
    )}
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] z-[55] flex justify-center">
      <div
        role="timer"
        aria-live="off"
        aria-label={label}
        onClick={() => setExpanded((e) => !e)}
        className={clsx(
          "animate-island-in pointer-events-auto cursor-pointer overflow-hidden bg-black text-white shadow-lg shadow-black/30",
          "transition-[width,height,border-radius] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
          expanded ? "h-[7.5rem] w-[min(20rem,calc(100vw-2rem))] rounded-[1.75rem]" : "h-9 w-36 rounded-full",
          done && "text-accent"
        )}
      >
        {expanded ? (
          <div className="flex h-full flex-col justify-between px-4 py-3">
            <div className="flex items-center gap-3">
              <span className="text-accent">
                <Ring value={value} size={40} stroke={4} />
              </span>
              <div className="min-w-0">
                <p className="text-xs text-white/60">{done ? "C'est reparti" : "Repos"}</p>
                <p className="font-heading text-2xl font-bold tabular-nums leading-tight text-white">
                  {done ? "Terminé" : formatRest(remaining)}
                </p>
              </div>
              {backHref && (
                <Link
                  href={backHref}
                  onClick={(e) => {
                    e.stopPropagation();
                    setExpanded(false);
                  }}
                  className="ml-auto flex shrink-0 items-center gap-0.5 rounded-full bg-white/15 py-1.5 pl-3 pr-2 text-sm font-semibold text-white active:bg-white/25"
                >
                  Séance <ChevronRight className="h-4 w-4" />
                </Link>
              )}
            </div>
            <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => adjustRest(-REST_ADJUST_MS)}
                disabled={done}
                className="flex-1 rounded-full bg-white/15 py-1.5 text-sm font-semibold text-white active:bg-white/25 disabled:opacity-40"
              >
                −15 s
              </button>
              <button
                type="button"
                onClick={() => adjustRest(REST_ADJUST_MS)}
                disabled={done}
                className="flex-1 rounded-full bg-white/15 py-1.5 text-sm font-semibold text-white active:bg-white/25 disabled:opacity-40"
              >
                +15 s
              </button>
              <button
                type="button"
                onClick={() => {
                  stopRest();
                  setExpanded(false);
                }}
                className="flex-1 rounded-full bg-accent py-1.5 text-sm font-semibold text-accent-foreground active:opacity-80"
              >
                {done ? "OK" : "Passer"}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex h-full items-center justify-between gap-2 pl-2.5 pr-3.5">
            <span className="text-accent">
              {done ? <Timer className="h-5 w-5" /> : <Ring value={value} size={22} stroke={3} />}
            </span>
            <span className={clsx("font-heading text-sm font-bold tabular-nums", done ? "text-accent" : "text-white")}>
              {done ? "Terminé" : formatRest(remaining)}
            </span>
          </div>
        )}
      </div>
    </div>
    </>
  );
}
