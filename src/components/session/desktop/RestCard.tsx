"use client";

import { useEffect, useState } from "react";
import { DeskCard } from "@/components/desktop/DeskCard";
import { REST_ADJUST_MS, adjustRest, formatRestSetting, stopRest, useRestTimer } from "@/lib/restTimer";
import { restCardState } from "@/lib/deskSession";

/**
 * Desktop rest timer of the live session: a big ring reading the same store
 * as the island. The end of the rest (vibration, clearing) stays with the
 * island, which is always mounted, only hidden here.
 */
export function RestCard({ restSeconds }: { restSeconds: number }) {
  const timer = useRestTimer();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!timer) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [timer]);

  const state = restCardState(timer, restSeconds, now);
  const pct = state.kind === "running" ? Math.round(state.progress * 100) : 0;

  return (
    <DeskCard title="Repos" aside={formatRestSetting(restSeconds)} className="flex flex-col gap-3">
      <div
        className="mx-auto mt-1 grid h-[170px] w-[170px] place-items-center rounded-full"
        style={{ background: `conic-gradient(var(--color-accent) 0 ${pct}%, var(--color-surface) ${pct}% 100%)` }}
      >
        <div className="grid h-[140px] w-[140px] place-items-center rounded-full bg-panel text-center">
          {state.kind === "off" ? (
            <span className="text-sm font-semibold text-muted">Désactivé</span>
          ) : (
            <span>
              <span className="block font-mono text-[34px] font-bold tabular-nums">{state.label}</span>
              <span className="text-[13px] text-muted">{state.kind === "running" ? "restant" : "par série"}</span>
            </span>
          )}
        </div>
      </div>
      {state.kind === "running" && (
        <div className="grid grid-cols-3 gap-2 text-[13px] font-semibold">
          <button onClick={() => adjustRest(-REST_ADJUST_MS)} className="rounded-xl bg-surface py-2.5">
            −15 s
          </button>
          <button onClick={() => adjustRest(REST_ADJUST_MS)} className="rounded-xl bg-surface py-2.5">
            +15 s
          </button>
          <button onClick={() => stopRest()} className="rounded-xl bg-surface py-2.5">
            Passer
          </button>
        </div>
      )}
    </DeskCard>
  );
}
