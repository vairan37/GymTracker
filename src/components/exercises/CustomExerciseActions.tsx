"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useToast } from "@/components/system/ToastProvider";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { invalidateCatalog } from "@/lib/offline/catalog";

/** The « ⋯ » menu on the owner's custom exercise: Modifier, Supprimer (publishing is a button at the bottom). */
export function CustomExerciseActions({
  exerciseId,
  name,
}: {
  exerciseId: string;
  name: string;
}) {
  const router = useRouter();
  const showToast = useToast();
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (
      !window.confirm(
        `Supprimer l'exercice "${name}" ? Il disparaîtra de la bibliothèque. Les séances où tu l'as déjà fait le gardent.`
      )
    )
      return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/exercises/${exerciseId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        showToast(data.error ?? "La suppression a échoué. Réessaie.");
        setDeleting(false);
        return;
      }
      void invalidateCatalog();
      showToast("Exercice supprimé");
      router.push("/exercises");
      router.refresh();
    } catch {
      showToast("Pas de connexion : l'exercice n'a pas été supprimé.");
      setDeleting(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions sur ${name}`}
          disabled={deleting}
          className="shrink-0 rounded-full border border-border p-2 text-muted active:bg-border disabled:opacity-50"
        >
          <MoreHorizontal className="h-5 w-5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => router.push(`/exercises/${exerciseId}/edit`)}>
          <Pencil /> Modifier
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={handleDelete} className="text-red-500 focus:text-red-500">
          <Trash2 className="text-red-500" /> Supprimer
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
