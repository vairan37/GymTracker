"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Check, ChevronRight, CloudOff, Timer } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import {
  REST_ADJUST_MS,
  adjustRest,
  formatRest,
  progress,
  remainingMs,
  stopRest,
  useRestTimer,
} from "@/lib/restTimer";
import { useSessionProgress, type Bead } from "@/lib/sessionProgress";
import { useIsDesktop } from "@/lib/useIsDesktop";
import { hideIslandOnDesk } from "@/lib/deskSession";
import { useBackClose } from "@/lib/useBackClose";
import { useRunningSessionHref } from "@/lib/useRunningSession";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import { pendingCount } from "@/lib/offline/sync";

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
 * « Hors ligne · n en attente » at the top of the opened island. Always
 * mounted while open, its row folds to nothing (grid 0fr) when the network
 * comes back, so the island shrinks smoothly instead of jumping.
 */
function OfflineDetail({ show, pending }: { show: boolean; pending: number }) {
  return (
    <div
      aria-hidden={!show}
      className={clsx(
        "grid shrink-0 transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
        show ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <p className="mb-2.5 flex items-center justify-center gap-1.5 rounded-full bg-amber-500/20 px-2.5 py-1 text-[13px] font-semibold text-amber-400">
          <CloudOff aria-hidden className="h-3.5 w-3.5 shrink-0" />
          Hors ligne{pending > 0 && ` · ${pending} en attente`}
        </p>
      </div>
    </div>
  );
}

const BEAD_LABEL = { todo: "pas commencé", started: "commencé", done: "terminé" } as const;

/**
 * The session's exercises as beads joined by a line, stepper-style:
 * grey = not started, coloured outline = started, filled + tick = every
 * planned set logged. The shown exercise stretches into a capsule. A link
 * turns coloured once the exercise on its left is finished.
 */
function Beads({ beads, selected, onSelect }: { beads: Bead[]; selected: number; onSelect: (i: number) => void }) {
  return (
    <div className="flex min-w-0 items-center overflow-x-auto [scrollbar-width:none]" onClick={(e) => e.stopPropagation()}>
      {beads.map((b, i) => (
        <Fragment key={b.id}>
          {i > 0 && (
            <span
              aria-hidden
              className={clsx(
                "h-0.5 w-3 shrink-0 rounded-full transition-colors duration-200",
                beads[i - 1].state === "done" ? "bg-accent" : "bg-white/25"
              )}
            />
          )}
          <button
            type="button"
            onClick={() => onSelect(i)}
            aria-label={`Exercice ${i + 1} : ${b.name}, ${BEAD_LABEL[b.state]}`}
            aria-current={i === selected ? "step" : undefined}
            // Full island height as hit area, widened over half of each link by
            // an invisible ::after (a negative margin would clip the end beads).
            className="relative flex h-9 shrink-0 items-center justify-center after:absolute after:inset-y-0 after:-inset-x-1.5"
          >
            <span
              className={clsx(
                "flex h-4 items-center justify-center rounded-full transition-[width,background-color] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
                i === selected ? "w-8" : "w-4",
                b.state === "todo" && "bg-white/25",
                b.state === "started" && "bg-white/25 ring-2 ring-inset ring-accent",
                b.state === "done" && "bg-accent text-accent-foreground"
              )}
            >
              {b.state === "done" && <Check className="h-3 w-3" strokeWidth={3.5} />}
            </span>
          </button>
        </Fragment>
      ))}
    </div>
  );
}

/** Signed out there: never an island (see ForgetRunningSession). */
const isAuthPage = (pathname: string) => ["/login", "/signup", "/verify-email", "/confirm-email", "/forgot-password", "/reset-password"].includes(pathname);

/** The running session's page when it is not this one: the island links to it. */
function useSessionElsewhere(pathname: string): string | null {
  const href = useRunningSessionHref();
  return href && href !== pathname ? href : null;
}

/**
 * Whether the island is on screen (a rest running, the beads of the session
 * page, or the way back to a session in progress). The sync pill steps
 * aside then: offline shows in the island instead (see SyncIndicator).
 */
export function useIslandShown(): boolean {
  const timer = useRestTimer();
  const pathname = usePathname();
  const session = useSessionProgress();
  const isDesktop = useIsDesktop();
  const elsewhere = useSessionElsewhere(pathname);
  const beads = !!session && session.href === pathname && session.beads.length > 0;
  if (isAuthPage(pathname)) return false;
  if (!timer && !beads && !elsewhere) return false;
  return !hideIslandOnDesk({ isDesktop, pathname, timerHref: timer?.href, sessionHref: session?.href });
}

/**
 * Whether pages should leave room at the top for the island: shown, and not
 * on the session page, which keeps its own room (pt-14) for the beads.
 */
export function useIslandRoom(): boolean {
  const shown = useIslandShown();
  const pathname = usePathname();
  return shown && !/^\/workouts\/[^/]+\/active/.test(pathname);
}

/**
 * Rest countdown as a black pill at the top centre, in the spirit of a
 * "dynamic island": compact while counting, tap to expand into -15 s /
 * +15 s / Passer. Lives in the root layout so it follows the lifter across
 * pages. On the session page it also carries the exercise beads, and stays
 * up between rests.
 */
export function RestIsland() {
  const timer = useRestTimer();
  const pathname = usePathname();
  const session = useSessionProgress();
  const isDesktop = useIsDesktop();
  const [now, setNow] = useState(() => Date.now());
  const [expanded, setExpanded] = useState(false);
  // Collapsed width in px when it follows the beads: an "auto" width can't
  // be animated, so the expand/collapse would jump instead of growing.
  const collapsedRef = useRef<HTMLDivElement>(null);
  const [collapsedWidth, setCollapsedWidth] = useState<number | null>(null);
  const notifiedFor = useRef<number | null>(null);
  // Offline: a yellow cloud at the end of the closed island, which can then
  // be opened even without a rest; the details sit at the top once open.
  const online = useOnlineStatus();
  const pending = useLiveQuery(() => pendingCount(), [], 0);
  // A session in progress, off its page: the island stays up to go back to it.
  const elsewhere = useSessionElsewhere(pathname);

  useEffect(() => {
    const el = collapsedRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setCollapsedWidth(el.offsetWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, [expanded, timer, session]);

  // The island can now outlive a rest (beads): fold it when the timer goes,
  // so the next rest doesn't open already expanded.
  const [hadTimer, setHadTimer] = useState(!!timer);
  if (hadTimer !== !!timer) {
    setHadTimer(!!timer);
    if (!timer) setExpanded(false);
  }
  // Opened only for its offline details: fold it when the network is back,
  // so it doesn't reopen by itself next time.
  // Without a rest or beads it is only the link back to the session.
  const openable = !!timer || (!online && !!session && session.href === pathname);
  const [wasOpenable, setWasOpenable] = useState(openable);
  if (wasOpenable !== openable) {
    setWasOpenable(openable);
    if (!openable) setExpanded(false);
  }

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

  // Fold it when the page changes (« Revenir à la séance »…): an open island
  // holds a history entry for the back button, which belongs to this page.
  const [shownOn, setShownOn] = useState(pathname);
  if (shownOn !== pathname) {
    setShownOn(pathname);
    setExpanded(false);
  }

  const beads = session && session.href === pathname && session.beads.length > 0 ? session : null;
  // Desktop session page: its own rest card and exercise list replace the
  // island. Returned after the effects, which still end the rest.
  const hidden =
    isAuthPage(pathname) ||
    (!timer && !beads && !elsewhere) ||
    hideIslandOnDesk({ isDesktop, pathname, timerHref: timer?.href, sessionHref: session?.href });
  // Back button: folds the open island instead of leaving the page.
  useBackClose(expanded && openable && !hidden, () => setExpanded(false));
  if (hidden) return null;

  const value = timer ? progress(timer, now) : 0;
  // Off the session page: offer the way back to it.
  const backHref = elsewhere ?? (timer?.href && pathname !== timer.href ? timer.href : null);
  // No rest running: the collapsed island is a plain link to the session.
  const sessionLink = !timer && !beads ? backHref : null;
  const label = done ? "Repos terminé" : `Repos : ${formatRest(remaining)} restantes`;
  const isExpanded = expanded && openable;
  // Explicit heights (an "auto" height can't be animated): the offline row
  // adds 2.25rem on top of the rest controls.
  const expandedHeight = timer ? (online ? "h-[7.5rem]" : "h-[9.75rem]") : "h-24";

  return (
    <>
    {isExpanded && (
      // Invisible full-screen catcher: a tap anywhere collapses the island
      // and is swallowed, so it can't also hit "Valider" or a stepper below.
      <div
        aria-hidden
        className="fixed inset-0 z-[55]"
        onPointerDown={(e) => e.preventDefault()}
        onClick={() => setExpanded(false)}
      />
    )}
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] z-[55] flex justify-center lg:left-[calc(14rem+2rem)] lg:right-4">
      <div
        onClick={openable ? () => setExpanded((e) => !e) : undefined}
        style={!isExpanded && beads && collapsedWidth != null ? { width: collapsedWidth } : undefined}
        className={clsx(
          "animate-island-in pointer-events-auto overflow-hidden bg-black text-white shadow-lg shadow-black/30",
          "transition-[width,height,border-radius] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)]",
          openable && "cursor-pointer",
          // Radii in px both ways (not rounded-full, an "infinite" radius that
          // only snaps to 28 px at the very end of the transition).
          isExpanded
            ? clsx(expandedHeight, "w-[min(20rem,calc(100vw-2rem))] rounded-[1.75rem]")
            : clsx("h-9 rounded-[18px]", sessionLink ? "w-max" : !beads && (online ? "w-36" : "w-48")),
          done && "text-accent"
        )}
      >
        {isExpanded ? (
          <div className="animate-island-content flex h-full flex-col px-4 py-3">
            <OfflineDetail show={!online} pending={pending} />
            {timer ? (
          <div
            role="timer"
            aria-live="off"
            aria-label={label}
            className="flex min-h-0 flex-1 flex-col justify-between"
          >
            <div className="flex items-center gap-3">
              <span className="text-accent">
                <Ring value={value} size={40} stroke={4} />
              </span>
              <div className="shrink-0">
                <p className="text-xs text-white/60">{done ? "C'est reparti" : "Repos"}</p>
                <p className="font-heading text-2xl font-bold tabular-nums leading-tight text-white">
                  {done ? "Terminé" : formatRest(remaining)}
                </p>
              </div>
              {beads && (
                <div className="ml-auto flex min-w-0 justify-end">
                  <Beads beads={beads.beads} selected={beads.selected} onSelect={beads.onSelect} />
                </div>
              )}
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
              beads && (
                <div className="flex flex-1 items-center justify-center">
                  <Beads beads={beads.beads} selected={beads.selected} onSelect={beads.onSelect} />
                </div>
              )
            )}
          </div>
        ) : sessionLink ? (
          <Link
            href={sessionLink}
            aria-label="Revenir à la séance en cours"
            className={clsx("animate-island-content flex h-full items-center gap-2 pl-3.5", online ? "pr-2.5" : "pr-1")}
          >
            <span aria-hidden className="relative flex h-2 w-2 shrink-0">
              <span className="absolute inset-0 animate-ping rounded-full bg-accent opacity-60 motion-reduce:hidden" />
              <span className="relative h-2 w-2 rounded-full bg-accent" />
            </span>
            <span className="text-sm font-semibold">Reprendre</span>
            <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-white/60" />
            {!online && (
              <span
                role="img"
                aria-label={pending > 0 ? `Hors ligne, ${pending} en attente` : "Hors ligne"}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-500/30 text-amber-400"
              >
                <CloudOff aria-hidden className="h-4 w-4" />
              </span>
            )}
          </Link>
        ) : (
          <div
            ref={collapsedRef}
            className={clsx(
              "animate-island-content flex h-full items-center",
              beads ? "w-max max-w-[calc(100vw-2rem)] pl-2.5" : "justify-between gap-2 pl-2.5",
              // Offline: the cloud's circle sits 4px from the top, bottom and end.
              !online ? "pr-1" : beads ? "pr-2.5" : "pr-3.5"
            )}
          >
            {timer && (
              <div
                role="timer"
                aria-live="off"
                aria-label={label}
                className={clsx("flex items-center gap-2", beads ? "shrink-0 pl-0.5 pr-2" : "min-w-0 flex-1 justify-between")}
              >
                <span className="text-accent">
                  {done ? <Timer className="h-5 w-5" /> : <Ring value={value} size={22} stroke={3} />}
                </span>
                <span className={clsx("font-heading text-sm font-bold tabular-nums", done ? "text-accent" : "text-white")}>
                  {done ? "Terminé" : formatRest(remaining)}
                </span>
              </div>
            )}
            {timer && beads && <span aria-hidden className="mr-2.5 h-4 w-px shrink-0 bg-white/25" />}
            {beads && <Beads beads={beads.beads} selected={beads.selected} onSelect={beads.onSelect} />}
            {!online && (
              <>
                <span aria-hidden className={clsx("animate-island-content h-4 w-px shrink-0 bg-white/25", beads && "ml-2.5 mr-2")} />
                <span
                  role="img"
                  aria-label={pending > 0 ? `Hors ligne, ${pending} en attente` : "Hors ligne"}
                  className="animate-island-pop flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-500/30 text-amber-400"
                >
                  <CloudOff aria-hidden className="h-4 w-4" />
                </span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
    </>
  );
}
