"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import type { ExerciseSummary } from "@/lib/types";

export function ExercisePicker({
  onAdd,
  onClose,
}: {
  onAdd: (exercise: ExerciseSummary) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ExerciseSummary[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const timeout = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/exercises?q=${encodeURIComponent(q)}&limit=30`,
          { signal: controller.signal }
        );
        const data = await res.json();
        setResults(data.exercises);
      } catch {
        // aborted or offline — keep previous results
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [q]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background">
      <div className="flex items-center gap-2 border-b border-border p-3">
        <input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setLoading(true);
          }}
          placeholder="Chercher un exercice..."
          className="flex-1 rounded-full border border-border bg-surface px-4 py-2.5"
        />
        <button
          onClick={onClose}
          className="shrink-0 rounded-full border border-border px-3 py-2 text-sm"
        >
          Fermer
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-3">
        {loading && results.length === 0 && (
          <p className="text-center text-muted">Chargement...</p>
        )}
        <ul className="space-y-2">
          {results.map((exercise) => (
            <li key={exercise.id}>
              <button
                onClick={() => onAdd(exercise)}
                className="flex w-full items-center gap-3 rounded-xl border border-border bg-surface p-3 text-left active:scale-[0.98] transition-transform"
              >
                <Image
                  src={exercise.image}
                  alt=""
                  width={48}
                  height={48}
                  unoptimized
                  className="h-12 w-12 shrink-0 rounded-lg object-cover bg-background"
                />
                <div className="min-w-0">
                  <p className="truncate font-medium">{exercise.name}</p>
                  <p className="truncate text-sm text-muted">
                    {exercise.target} · {exercise.equipment}
                  </p>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
