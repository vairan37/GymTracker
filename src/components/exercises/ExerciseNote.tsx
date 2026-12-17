"use client";

import { useState } from "react";
import clsx from "clsx";
import { Pencil } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { localDb } from "@/lib/offline/db";
import { setExerciseNote } from "@/lib/offline/writes";
import { EXERCISE_NOTE_MAX } from "@/lib/sync/protocol";

/**
 * The user's own note on an exercise (machine settings…), read from and
 * written to the device (synced like the sets, offline included). Returns
 * the pieces for the caller to place: the pencil next to the name while
 * there is no note, the muted line under it once there is one, and the
 * field that replaces the line while editing.
 */
export function useExerciseNote(exerciseId: string) {
  const text = useLiveQuery(async () => (await localDb.exerciseNotes.get(exerciseId))?.text ?? "", [exerciseId], "");
  const [editing, setEditing] = useState(false);
  const start = () => setEditing(true);

  const pencil =
    !text && !editing ? (
      <button
        type="button"
        onClick={start}
        aria-label="Ajouter une note"
        className="-m-1.5 shrink-0 rounded-full p-1.5 text-muted active:bg-border"
      >
        <Pencil className="h-3.5 w-3.5" />
      </button>
    ) : null;

  const line =
    text && !editing ? (
      <button
        type="button"
        onClick={start}
        aria-label={`Ma note : ${text}. Modifier`}
        className="flex max-w-full min-w-0 items-center gap-1 text-left text-xs text-muted active:opacity-70"
      >
        <Pencil aria-hidden className="h-3 w-3 shrink-0" />
        <span className="truncate">{text}</span>
      </button>
    ) : null;

  const editor = editing ? (
    <NoteField
      initial={text}
      onDone={(next) => {
        setEditing(false);
        if (next !== null) void setExerciseNote(exerciseId, next);
      }}
    />
  ) : null;

  return { text, editing, start, pencil, line, editor };
}

/** Saved when it loses the focus; Escape cancels. */
function NoteField({ initial, onDone }: { initial: string; onDone: (text: string | null) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <textarea
      autoFocus
      value={value}
      maxLength={EXERCISE_NOTE_MAX}
      rows={Math.min(4, Math.max(2, value.split("\n").length))}
      onChange={(e) => setValue(e.target.value)}
      onFocus={(e) => e.currentTarget.setSelectionRange(value.length, value.length)}
      onBlur={() => onDone(value)}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onDone(null);
        }
      }}
      placeholder="Réglages, repères…"
      aria-label="Ma note sur cet exercice"
      className={clsx(
        "mt-2 w-full resize-none rounded-xl border border-border bg-surface px-3 py-2 text-sm",
        "outline-none focus:border-accent"
      )}
    />
  );
}

/**
 * A « Ma note » block for an exercise sheet: the line, the pencil and its
 * label when there is none yet, the field while editing.
 */
export function ExerciseNoteSection({ exerciseId, className }: { exerciseId: string; className?: string }) {
  const note = useExerciseNote(exerciseId);
  return (
    <div className={className}>
      {note.editor ?? (
        <button
          type="button"
          onClick={note.start}
          className="flex w-full min-w-0 items-start gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-left text-sm active:bg-border"
        >
          <Pencil aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted" />
          {note.text ? (
            <span className="min-w-0 whitespace-pre-line break-words">{note.text}</span>
          ) : (
            <span className="text-muted">Ajouter une note</span>
          )}
        </button>
      )}
    </div>
  );
}
