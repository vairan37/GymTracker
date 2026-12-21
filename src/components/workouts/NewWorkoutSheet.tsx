"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ArrowRight, Calendar } from "lucide-react";
import { Dialog } from "radix-ui";
import { parisTodayIso } from "@/lib/dates";
import { dayLabel } from "@/lib/dayLabel";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";
import { OfflineNotice } from "@/components/system/OfflineNotice";
import { useBackClose } from "@/lib/useBackClose";
import type { CreateWorkoutInput, CreateWorkoutResponse } from "@/lib/workoutModel";

/**
 * Phone « Nouvelle séance »: a bottom sheet over the page, name, day (or
 * Template) and one button. Créer opens the workout with the exercise picker.
 */
export function NewWorkoutSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const online = useOnlineStatus();
  const router = useRouter();
  useBackClose(open, () => onOpenChange(false));
  const [name, setName] = useState("");
  // Today in Paris: toISOString() would give the UTC date, i.e. yesterday
  // between midnight and 2 a.m.
  const [today] = useState(() => parisTodayIso());
  const [date, setDate] = useState(today);
  const [isTemplate, setIsTemplate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dateInput = useRef<HTMLInputElement>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const body: CreateWorkoutInput = {
        name: name.trim(),
        isTemplate,
        date: isTemplate ? null : new Date(date).toISOString(),
      };
      const res = await fetch("/api/workouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error("failed");
      const { workout }: CreateWorkoutResponse = await res.json();
      router.push(`/workouts/${workout.id}?add=1`);
    } catch {
      setError("Impossible de créer la séance. Réessaie.");
      setSubmitting(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/45" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-x-0 bottom-0 z-[60] mx-auto max-w-lg rounded-t-3xl bg-background px-5 pt-2.5 pb-[calc(env(safe-area-inset-bottom)+1.75rem)] shadow-[0_-8px_30px_rgba(0,0,0,0.12)]"
        >
          <div aria-hidden="true" className="mx-auto h-[5px] w-10 rounded-full bg-border" />
          <Dialog.Title className="mt-4 font-heading text-xl font-bold">Nouvelle séance</Dialog.Title>

          <form onSubmit={handleSubmit} className="mt-4">
            <label htmlFor="new-workout-name" className="sr-only">
              Nom
            </label>
            <input
              id="new-workout-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nom : Push, Leg day…"
              maxLength={100}
              autoFocus
              className="w-full rounded-[14px] border-2 border-accent bg-surface px-3.5 py-3.5 text-base outline-none"
            />

            <div className="mt-3 grid grid-cols-2 gap-2">
              {/* The label shows the day; the native date picker sits invisible on top of it. */}
              <label
                className={clsx(
                  "relative flex items-center justify-center gap-1.5 rounded-[14px] border border-border bg-surface py-3 text-sm font-medium",
                  isTemplate && "opacity-40"
                )}
              >
                <Calendar className="h-4 w-4" aria-hidden="true" />
                {isTemplate ? "Sans date" : dayLabel(date, today)}
                <input
                  ref={dateInput}
                  type="date"
                  aria-label="Date de la séance"
                  value={date}
                  disabled={isTemplate}
                  onChange={(e) => e.target.value && setDate(e.target.value)}
                  onClick={() => dateInput.current?.showPicker?.()}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
              <button
                type="button"
                role="switch"
                aria-checked={isTemplate}
                onClick={() => setIsTemplate((t) => !t)}
                className="flex items-center justify-center gap-2 rounded-[14px] border border-border bg-surface py-3 text-sm font-medium"
              >
                <span
                  aria-hidden="true"
                  className={clsx("relative h-[18px] w-8 rounded-full transition-colors", isTemplate ? "bg-accent" : "bg-border")}
                >
                  <span
                    className={clsx(
                      "absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white transition-all",
                      isTemplate ? "left-4" : "left-0.5"
                    )}
                  />
                </span>
                Template
              </button>
            </div>

            {error && (
              <p role="alert" className="mt-3 text-sm text-red-500">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={!name.trim() || submitting || !online}
              className="mt-[18px] flex w-full items-center justify-center gap-2 rounded-full bg-accent py-4 font-semibold text-accent-foreground transition-transform active:scale-[0.98] disabled:opacity-50"
            >
              {submitting ? "Création…" : "Créer et ajouter des exercices"}
              {!submitting && <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />}
            </button>
            {!online && <OfflineNotice>Hors ligne : créer une séance demande une connexion.</OfflineNotice>}
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
