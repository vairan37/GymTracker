"use client";

import { useRouter } from "next/navigation";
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
  const router = useRouter();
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
          onSelect={async () => {
            if (await confirmAndDeleteWorkout({ id, name, isTemplate }))
              router.refresh();
          }}
        >
          <Trash2 /> Supprimer
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
