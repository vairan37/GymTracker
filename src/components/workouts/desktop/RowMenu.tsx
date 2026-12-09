"use client";

import { MoreHorizontal, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { confirmAndDeleteWorkout } from "@/lib/workoutActions";

/** « ⋯ » menu of a template card or a past session row: delete. */
export function RowMenu({
  id,
  name,
  isTemplate,
}: {
  id: string;
  name: string;
  isTemplate: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions sur ${name}`}
          className="rounded-[10px] p-1.5 text-muted hover:bg-surface hover:text-foreground"
        >
          <MoreHorizontal className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem
          variant="destructive"
          onSelect={() => void confirmAndDeleteWorkout({ id, name, isTemplate })}
        >
          <Trash2 /> Supprimer
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
