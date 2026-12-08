"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { BookOpen, ChartNoAxesColumn, GripVertical, MoreHorizontal, Pencil } from "lucide-react";
import { DndContext, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useToast } from "@/components/system/ToastProvider";
import { DeleteWorkoutButton } from "./DeleteWorkoutButton";
import { StartWorkoutButton } from "./StartWorkoutButton";
import { NewWorkoutSheet } from "./NewWorkoutSheet";
import { saveTemplateOrder } from "@/lib/workoutActions";

export type WorkoutListItem = {
  id: string;
  name: string;
  /** Already formatted ("2 déc. 2026"), sessions only. */
  date: string | null;
  exercises: number;
};

const ROW = "flex items-center gap-2 rounded-xl border border-border bg-surface p-3";

function Summary({ item }: { item: WorkoutListItem }) {
  return (
    <>
      <span className="block truncate font-medium">{item.name}</span>
      {item.date && <span className="block text-sm text-muted">{item.date}</span>}
      <span className="text-sm text-muted">{item.exercises} exercice(s)</span>
    </>
  );
}

/** A template in edit mode: drag handle + delete, no link nor start button. */
function SortableTemplate({ item }: { item: WorkoutListItem }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : undefined }}
      className={clsx(ROW, isDragging && "shadow-lg")}
    >
      <button {...attributes} {...listeners} aria-label={`Déplacer ${item.name}`} className="shrink-0 touch-none p-1 text-muted">
        <GripVertical className="h-5 w-5" />
      </button>
      <div className="min-w-0 flex-1">
        <Summary item={item} />
      </div>
      <DeleteWorkoutButton workoutId={item.id} name={item.name} isTemplate />
    </li>
  );
}

/**
 * The "Séances" page lists. The "⋯" menu opens the week simulation or the
 * exercise library, or
 * switches to edit mode: templates
 * can be dragged into a new order (saved for this account, also used on the
 * home page) and every row shows its delete button, hidden otherwise.
 */
export function WorkoutsView({
  templates: initialTemplates,
  sessions,
}: {
  templates: WorkoutListItem[];
  sessions: WorkoutListItem[];
}) {
  const router = useRouter();
  const showToast = useToast();
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [templates, setTemplates] = useState(initialTemplates);
  // New data from the server (a delete, a refresh) wins over the local order.
  const [synced, setSynced] = useState(initialTemplates);
  if (synced !== initialTemplates) {
    setSynced(initialTemplates);
    setTemplates(initialTemplates);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } })
  );

  async function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const previous = templates;
    const reordered = arrayMove(
      templates,
      templates.findIndex((t) => t.id === active.id),
      templates.findIndex((t) => t.id === over.id)
    );
    setTemplates(reordered);
    if (!(await saveTemplateOrder(reordered.map((t) => t.id)))) {
      setTemplates(previous);
      showToast("L'ordre n'a pas pu être enregistré");
    }
  }

  function stopEditing() {
    setEditing(false);
    // The home page reads the same order.
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-lg px-4 pb-8">
      <div className="flex items-center justify-between gap-2 pt-4">
        <h1 className="text-xl font-heading font-bold">Séances</h1>
        {editing ? (
          <button
            onClick={stopEditing}
            className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-foreground"
          >
            Terminer
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-foreground"
            >
              + Nouvelle
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Actions sur les séances"
                  className="rounded-full border border-border p-2 text-muted active:bg-border"
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setEditing(true)}>
                  <Pencil /> Modifier
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => router.push("/workouts/simulation")}>
                  <ChartNoAxesColumn /> Simuler ma semaine
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => router.push("/exercises")}>
                  <BookOpen /> Bibliothèque d&apos;exercices
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>

      <section className="mt-5">
        <h2 className="text-sm font-medium text-muted">Templates</h2>
        {templates.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            Aucun template. Crée-en un pour réutiliser une séance type (ex: &quot;Push A&quot;, &quot;Leg day&quot;).
          </p>
        ) : editing ? (
          <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
            <SortableContext items={templates.map((t) => t.id)} strategy={verticalListSortingStrategy}>
              <ul className="mt-2 space-y-2">
                {templates.map((t) => (
                  <SortableTemplate key={t.id} item={t} />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        ) : (
          <ul className="mt-2 space-y-2">
            {templates.map((t) => (
              <li key={t.id} className={ROW}>
                <Link href={`/workouts/${t.id}`} className="min-w-0 flex-1">
                  <Summary item={t} />
                </Link>
                <StartWorkoutButton workoutId={t.id} isTemplate label="Démarrer" />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-5">
        <h2 className="text-sm font-medium text-muted">Séances</h2>
        {sessions.length === 0 ? (
          <p className="mt-3 text-sm text-muted">Aucune séance pour l&apos;instant.</p>
        ) : (
          <ul className="mt-2 space-y-2">
            {sessions.map((s) => (
              <li key={s.id} className={ROW}>
                <Link href={`/workouts/${s.id}`} className="min-w-0 flex-1">
                  <Summary item={s} />
                </Link>
                {editing ? (
                  <DeleteWorkoutButton workoutId={s.id} name={s.name} isTemplate={false} />
                ) : (
                  <StartWorkoutButton workoutId={s.id} isTemplate={false} label="Reprendre" />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <NewWorkoutSheet open={creating} onOpenChange={setCreating} />
    </div>
  );
}
