"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { useToast } from "@/components/system/ToastProvider";

/** Edit and delete buttons on the owner's custom exercise. */
export function CustomExerciseActions({ exerciseId, name }: { exerciseId: string; name: string }) {
  const router = useRouter();
  const showToast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDelete() {
    if (
      !window.confirm(
        `Supprimer l'exercice "${name}" ? Il disparaîtra de la bibliothèque. Les séances où tu l'as déjà fait le gardent.`
      )
    )
      return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/exercises/${exerciseId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "La suppression a échoué. Réessaie.");
        setBusy(false);
        return;
      }
      showToast("Exercice supprimé");
      router.push("/exercises");
      router.refresh();
    } catch {
      setError("Pas de connexion : l'exercice n'a pas été supprimé.");
      setBusy(false);
    }
  }

  return (
    <div className="mt-3">
      <div className="flex gap-2">
        <Link
          href={`/exercises/${exerciseId}/edit`}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-border bg-surface py-2 text-sm font-medium"
        >
          <Pencil className="h-4 w-4" /> Modifier
        </Link>
        <button
          type="button"
          onClick={handleDelete}
          disabled={busy}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-border bg-surface py-2 text-sm font-medium text-red-500 disabled:opacity-50"
        >
          <Trash2 className="h-4 w-4" /> {busy ? "Suppression…" : "Supprimer"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-500">
          {error}
        </p>
      )}
    </div>
  );
}
