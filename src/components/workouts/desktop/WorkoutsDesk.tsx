"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BookOpen, ChartNoAxesColumn } from "lucide-react";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
} from "@dnd-kit/sortable";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { DeskCard } from "@/components/desktop/DeskCard";
import { useToast } from "@/components/system/ToastProvider";
import { saveTemplateOrder } from "@/lib/workoutActions";
import { StartWorkoutButton } from "../StartWorkoutButton";
import { TemplateCard, type DeskTemplate } from "./TemplateCard";
import { RowMenu } from "./RowMenu";

export type DeskSession = {
  id: string;
  name: string;
  /** « Jeu. 3 déc. » */ day: string;
  exercises: number;
};

/** Desktop « Séances »: template cards (drag the grip to reorder), then the past sessions. */
export function WorkoutsDesk({
  templates: initial,
  sessions,
}: {
  templates: DeskTemplate[];
  sessions: DeskSession[];
}) {
  const router = useRouter();
  const showToast = useToast();
  const [templates, setTemplates] = useState(initial);
  // New data from the server (a delete, a refresh) wins over the local order.
  const [synced, setSynced] = useState(initial);
  if (synced !== initial) {
    setSynced(initial);
    setTemplates(initial);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );

  async function handleDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const previous = templates;
    const reordered = arrayMove(
      templates,
      templates.findIndex((t) => t.id === active.id),
      templates.findIndex((t) => t.id === over.id),
    );
    setTemplates(reordered);
    if (await saveTemplateOrder(reordered.map((t) => t.id))) {
      // The home page and the phone list read the same order.
      router.refresh();
    } else {
      setTemplates(previous);
      showToast("L'ordre n'a pas pu être enregistré");
    }
  }

  const n = templates.length;
  return (
    <div className="flex flex-col gap-4">
      <DesktopTopBar
        title="Séances"
        subtitle={`${n} séance${n !== 1 ? "s" : ""} type${n !== 1 ? "s" : ""}${n > 1 ? " · glisse ⠿ pour réordonner" : ""}`}
        actions={
          <>
            <Link
              href="/workouts/simulation"
              className="flex items-center gap-1.5 whitespace-nowrap rounded-btn bg-panel px-4 py-2.5 text-sm font-semibold"
            >
              <ChartNoAxesColumn className="h-4 w-4" /> Simuler ma semaine
            </Link>
            <Link
              href="/exercises"
              className="flex items-center gap-1.5 whitespace-nowrap rounded-btn bg-panel px-4 py-2.5 text-sm font-semibold"
            >
              <BookOpen className="h-4 w-4" /> Exercices
            </Link>
            <Link
              href="/workouts/new"
              className="whitespace-nowrap rounded-btn bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground"
            >
              + Nouvelle séance
            </Link>
          </>
        }
      />

      <DndContext
        id="workouts-desk"
        sensors={sensors}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={templates.map((t) => t.id)}
          strategy={rectSortingStrategy}
        >
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-3">
            {templates.map((t, i) => (
              <TemplateCard key={t.id} template={t} next={i === 0} />
            ))}
            <Link
              href="/workouts/new"
              className="grid min-h-[200px] place-items-center rounded-[18px] border-2 border-dashed border-border font-semibold text-muted hover:border-accent hover:text-accent"
            >
              + Nouvelle séance
            </Link>
          </div>
        </SortableContext>
      </DndContext>

      <DeskCard
        title="Séances passées"
      >
        {sessions.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            Aucune séance pour l&apos;instant.
          </p>
        ) : (
          <table className="mt-2 w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] text-muted">
                <th className="py-2 font-medium">Date</th>
                <th className="py-2 pl-3 font-medium">Séance</th>
                <th className="py-2 pl-3 text-right font-medium">Exercices</th>
                <th className="w-0 py-2 pl-3" />
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr
                  key={s.id}
                  className="relative border-t border-border hover:bg-surface"
                >
                  <td className="whitespace-nowrap py-2 text-muted">{s.day}</td>
                  <td className="max-w-0 truncate py-2 pl-3 font-semibold">
                    <Link
                      href={`/workouts/${s.id}`}
                      className="after:absolute after:inset-0"
                    >
                      {s.name}
                    </Link>
                  </td>
                  <td className="py-2 pl-3 text-right tabular-nums">
                    {s.exercises}
                  </td>
                  <td className="py-2 pl-3">
                    <div className="relative z-10 flex items-center justify-end gap-1">
                      <StartWorkoutButton
                        workoutId={s.id}
                        isTemplate={false}
                        label="Reprendre"
                        className="px-3 py-1.5 text-xs"
                      />
                      <RowMenu id={s.id} name={s.name} isTemplate={false} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </DeskCard>
    </div>
  );
}
