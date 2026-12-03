"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { Check, ChevronDown, Plus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Status = { kind: "ok" | "error"; text: string } | null;

/** « Ajouter à une séance ▾ »: adds the exercise at the end of one of the user's templates. */
export function AddToTemplateMenu({
  exerciseId,
  exerciseName,
  templates,
  variant,
}: {
  exerciseId: string;
  exerciseName: string;
  templates: { id: string; name: string }[];
  variant: "icon" | "button";
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>(null);

  useEffect(() => {
    if (!status) return;
    const t = setTimeout(() => setStatus(null), 2500);
    return () => clearTimeout(t);
  }, [status]);

  async function add(template: { id: string; name: string }) {
    setBusy(true);
    try {
      const res = await fetch("/api/workout-exercises", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workoutId: template.id,
          exerciseId,
          plannedSets: 3,
        }),
      });
      setStatus(
        res.ok
          ? { kind: "ok", text: `Ajouté à ${template.name}` }
          : { kind: "error", text: "Impossible d'ajouter l'exercice" },
      );
    } catch {
      setStatus({ kind: "error", text: "Impossible d'ajouter l'exercice" });
    } finally {
      setBusy(false);
    }
  }

  const trigger =
    variant === "icon" ? (
      <button
        type="button"
        disabled={busy}
        aria-label={`Ajouter ${exerciseName} à une séance`}
        title={status?.text}
        className={clsx(
          "flex h-[26px] w-[26px] items-center justify-center rounded-[8px] disabled:opacity-50",
          status?.kind === "ok"
            ? "bg-accent text-accent-foreground"
            : "bg-accent-100 text-accent-700",
        )}
      >
        {status?.kind === "ok" ? (
          <Check className="h-3.5 w-3.5" />
        ) : (
          <Plus className="h-3.5 w-3.5" />
        )}
      </button>
    ) : (
      <button
        type="button"
        disabled={busy}
        className="flex w-full items-center justify-center gap-1.5 rounded-btn bg-accent py-2.5 text-sm font-semibold text-accent-foreground disabled:opacity-50"
      >
        <Plus className="h-4 w-4" /> Ajouter à une séance{" "}
        <ChevronDown className="h-4 w-4" />
      </button>
    );

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="max-h-72 min-w-52 overflow-y-auto"
        >
          <DropdownMenuLabel className="text-xs text-muted">
            Ajouter à…
          </DropdownMenuLabel>
          {templates.length === 0 ? (
            <>
              <DropdownMenuItem disabled>Aucune séance type</DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/workouts/new">Créer une séance</Link>
              </DropdownMenuItem>
            </>
          ) : (
            templates.map((t) => (
              <DropdownMenuItem key={t.id} onSelect={() => void add(t)}>
                {t.name}
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {/* Spoken for both variants; shown under the button only. */}
      <p
        role="status"
        className={clsx(
          variant === "icon" ? "sr-only" : "mt-1.5 min-h-4 text-center text-xs",
          status?.kind === "error" ? "text-red-500" : "text-muted",
        )}
      >
        {status?.text}
      </p>
    </>
  );
}
