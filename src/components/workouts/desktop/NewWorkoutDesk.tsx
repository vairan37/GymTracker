"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ArrowRight, BookOpen, Check, Copy, Dumbbell, Plus, Search } from "lucide-react";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { DeskCard } from "@/components/desktop/DeskCard";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { bodyPartLabel } from "@/lib/bodyPartLabels";
import { EQUIPMENT_GROUPS, equipmentGroupOf } from "@/lib/stats";
import { parisTodayIso } from "@/lib/dates";
import { createCta, type CreateMode } from "@/lib/deskSession";
import type { ExerciseSummary } from "@/lib/types";

type TemplateOption = { id: string; name: string; exerciseCount: number };

const MODES: { key: CreateMode; icon: typeof Dumbbell; title: string; hint: string }[] = [
  { key: "muscles", icon: Dumbbell, title: "Par muscles", hint: "On te propose des exercices" },
  { key: "exercises", icon: BookOpen, title: "Par exercices", hint: "Tu choisis dans le catalogue" },
  { key: "template", icon: Copy, title: "Depuis une séance type", hint: "Copie une séance existante" },
];

const equipmentLabel = (equipment: string) =>
  EQUIPMENT_GROUPS.find((g) => g.key === equipmentGroupOf(equipment))?.label ?? equipment;

/** Desktop /workouts/new: name, type and how to compose on the left; the composing panel on the right. */
export function NewWorkoutDesk({ templates, bodyParts }: { templates: TemplateOption[]; bodyParts: string[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [isTemplate, setIsTemplate] = useState(true);
  const [date, setDate] = useState(() => parisTodayIso());
  const [mode, setMode] = useState<CreateMode>("muscles");
  const [muscles, setMuscles] = useState<string[]>([]);
  const [candidates, setCandidates] = useState<ExerciseSummary[]>([]);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [templateId, setTemplateId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Proposed exercises follow the chosen muscles (hundreds for some: none
  // pre-checked, the API takes 50 at most). Checks of muscles still chosen stay.
  const muscleKey = muscles.join(",");
  useEffect(() => {
    if (!muscleKey) return;
    const ctrl = new AbortController();
    fetch(`/api/exercises?bodyPart=${encodeURIComponent(muscleKey)}&limit=500`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("failed"))))
      .then((data: { exercises: ExerciseSummary[] }) => {
        setCandidates(data.exercises);
        const ids = new Set(data.exercises.map((ex) => ex.id));
        setChecked((prev) => new Set([...prev].filter((id) => ids.has(id))));
      })
      .catch((e: unknown) => {
        if ((e as Error).name !== "AbortError") setError("Impossible de charger les exercices. Réessaie.");
      });
    return () => ctrl.abort();
  }, [muscleKey]);

  const shown = useMemo(() => {
    if (!muscleKey) return [];
    const query = q.trim().toLowerCase();
    return query ? candidates.filter((ex) => ex.name.toLowerCase().includes(query)) : candidates;
  }, [candidates, q, muscleKey]);
  const checkedIds = muscleKey ? candidates.filter((ex) => checked.has(ex.id)).map((ex) => ex.id) : [];

  const template = templates.find((t) => t.id === templateId) ?? null;
  const cta = createCta(mode, { checkedCount: checkedIds.length, templateName: template?.name ?? null, name });

  function toggleMuscle(bp: string) {
    setMuscles((prev) => (prev.includes(bp) ? prev.filter((m) => m !== bp) : [...prev, bp]));
  }

  function toggleExercise(id: string) {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function post(url: string, body: unknown) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error("failed");
    return res.json();
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (cta.disabled || submitting) return;
    setSubmitting(true);
    setError(null);
    const dateIso = isTemplate ? null : new Date(date).toISOString();
    try {
      let id: string;
      if (mode === "template" && template) {
        const { workout } = await post(`/api/workouts/${template.id}/duplicate`, {
          name: name.trim(),
          asTemplate: isTemplate,
          date: dateIso,
        });
        id = workout.id;
      } else {
        const { workout } = await post("/api/workouts", { name: name.trim(), isTemplate, date: dateIso });
        id = workout.id;
        // The workout exists now: if adding the exercises fails, open it
        // anyway rather than leave an empty one behind and create another on retry.
        if (mode === "muscles") {
          await post(`/api/workouts/${id}/suggest-exercises`, { exerciseIds: checkedIds }).catch(() => {});
        }
      }
      router.push(`/workouts/${id}`);
    } catch {
      setError("Impossible de créer la séance. Réessaie.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleCreate} className="flex h-[calc(100dvh-2rem)] min-h-[640px] flex-col gap-4">
      <DesktopTopBar
        title="Nouvelle séance"
        actions={
          <Link
            href="/workouts"
            className="rounded-xl bg-panel px-4 py-2.5 text-[13px] font-semibold hover:bg-surface"
          >
            Annuler
          </Link>
        }
      />
      <div className="grid min-h-0 flex-1 grid-cols-[400px_minmax(0,1fr)] gap-4">
        <DeskCard className="flex min-h-0 flex-col gap-5 overflow-y-auto">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-muted">Nom</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Push A, Leg day..."
              autoFocus
              className="w-full rounded-xl border border-border bg-surface px-3.5 py-3"
            />
          </label>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-muted">Type</span>
            <div className="inline-flex gap-1 rounded-xl bg-surface p-1" role="radiogroup">
              {[
                { v: true, label: "Séance type" },
                { v: false, label: "Séance datée" },
              ].map((o) => (
                <button
                  key={o.label}
                  type="button"
                  role="radio"
                  aria-checked={isTemplate === o.v}
                  onClick={() => setIsTemplate(o.v)}
                  className={clsx(
                    "rounded-lg px-3.5 py-2 text-[13px] font-semibold",
                    isTemplate === o.v ? "bg-panel shadow-sm" : "text-muted"
                  )}
                >
                  {o.label}
                </button>
              ))}
            </div>
            {!isTemplate && (
              <input
                type="date"
                aria-label="Date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-3 block w-full rounded-xl border border-border bg-surface px-3.5 py-2.5"
              />
            )}
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold text-muted">Composer</span>
            <div className="flex flex-col gap-2.5" role="radiogroup">
              {MODES.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  role="radio"
                  aria-checked={mode === m.key}
                  onClick={() => setMode(m.key)}
                  className={clsx(
                    "flex items-center gap-3 rounded-2xl border-2 p-3.5 text-left",
                    mode === m.key ? "border-accent bg-accent-100" : "border-border"
                  )}
                >
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-surface">
                    <m.icon className="h-4 w-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{m.title}</span>
                    <span className="block truncate text-xs text-muted">{m.hint}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-500">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={cta.disabled || submitting}
            className="mt-auto flex items-center justify-center gap-2 rounded-2xl bg-accent py-3.5 text-[15px] font-semibold text-accent-foreground disabled:opacity-50"
          >
            {submitting ? "Création..." : cta.label}
            {!submitting && <ArrowRight className="h-4 w-4" />}
          </button>
        </DeskCard>

        <DeskCard className="flex min-h-0 flex-col gap-3">
          {mode === "muscles" && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Muscles ciblés</h2>
                {muscles.length > 0 && (
                  <span className="text-xs text-muted">
                    {muscles.length} choisi{muscles.length > 1 ? "s" : ""}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {bodyParts.map((bp) => (
                  <button
                    key={bp}
                    type="button"
                    aria-pressed={muscles.includes(bp)}
                    onClick={() => toggleMuscle(bp)}
                    className={clsx(
                      "rounded-full px-3.5 py-1.5 text-xs font-semibold",
                      muscles.includes(bp) ? "bg-accent-100 text-accent-700" : "bg-surface text-muted"
                    )}
                  >
                    {bodyPartLabel(bp)}
                  </button>
                ))}
              </div>
              {muscleKey && (
                <>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <h2 className="whitespace-nowrap text-sm font-semibold">Exercices proposés</h2>
                    <label className="flex w-64 min-w-0 shrink items-center gap-2 rounded-xl bg-surface px-3 py-2 text-[13px]">
                      <Search className="h-4 w-4 text-muted" />
                      <input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Rechercher"
                        className="min-w-0 flex-1 bg-transparent outline-none"
                      />
                    </label>
                  </div>
                  <ul className="-mx-1 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-1">
                    {shown.map((ex) => {
                      const on = checked.has(ex.id);
                      return (
                        <li key={ex.id}>
                          <button
                            type="button"
                            aria-pressed={on}
                            onClick={() => toggleExercise(ex.id)}
                            className={clsx(
                              "flex w-full items-center gap-3 rounded-xl p-2.5 text-left text-[13px]",
                              on ? "bg-accent-100" : "hover:bg-surface"
                            )}
                          >
                            <ExerciseImage
                              src={ex.image}
                              size={52}
                              className="h-[52px] w-[52px] shrink-0 rounded-xl bg-surface object-cover"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-semibold">{ex.name}</span>
                              <span className="block truncate text-[11px] text-muted">
                                {bodyPartLabel(ex.bodyPart)} · {equipmentLabel(ex.equipment)}
                              </span>
                            </span>
                            {on ? (
                              <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                            ) : (
                              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-accent-100 text-accent-700">
                                <Plus className="h-3.5 w-3.5" />
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </>
          )}

          {mode === "exercises" && (
            <div className="m-auto flex flex-col items-center gap-2 text-center">
              <BookOpen className="h-8 w-8 text-muted" />
              <p className="text-sm text-muted">Le catalogue s&apos;ouvre dans l&apos;éditeur.</p>
            </div>
          )}

          {mode === "template" && (
            <>
              <h2 className="text-sm font-semibold">Séances types</h2>
              {templates.length === 0 ? (
                <p className="text-sm text-muted">Aucune séance type.</p>
              ) : (
                <ul className="flex flex-col gap-2" role="radiogroup">
                  {templates.map((t) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        role="radio"
                        aria-checked={templateId === t.id}
                        onClick={() => setTemplateId(t.id)}
                        className={clsx(
                          "flex w-full items-center gap-3 rounded-xl border-2 p-3 text-left",
                          templateId === t.id ? "border-accent bg-accent-100" : "border-transparent bg-surface"
                        )}
                      >
                        <span className="min-w-0 flex-1 truncate font-heading font-bold">{t.name}</span>
                        <span className="text-xs text-muted">
                          {t.exerciseCount} exercice{t.exerciseCount > 1 ? "s" : ""}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </DeskCard>
      </div>
    </form>
  );
}
