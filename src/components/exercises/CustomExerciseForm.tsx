"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ArrowLeft } from "lucide-react";
import { useToast } from "@/components/system/ToastProvider";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import {
  EQUIPMENT_OPTIONS,
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MUSCLE_GROUP_OPTIONS,
} from "@/lib/customExercises";

type ImageMode = "none" | "upload" | "url";

const IMAGE_MODES: { value: ImageMode; label: string }[] = [
  { value: "none", label: "Aucune" },
  { value: "upload", label: "Fichier" },
  { value: "url", label: "URL" },
];

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={clsx(
        "rounded-full border px-3 py-1.5 text-sm transition-colors",
        selected ? "border-accent bg-accent text-accent-foreground" : "border-border bg-surface"
      )}
    >
      {children}
    </button>
  );
}

export function CustomExerciseForm() {
  const router = useRouter();
  const showToast = useToast();
  const [name, setName] = useState("");
  const [muscleGroup, setMuscleGroup] = useState<string | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const [instructions, setInstructions] = useState("");
  const [imageMode, setImageMode] = useState<ImageMode>("none");
  const [file, setFile] = useState<{ file: File; preview: string } | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // The object URL previewing the picked file, released when replaced or on unmount.
  const previewRef = useRef<string | null>(null);
  useEffect(() => () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
  }, []);

  const preview = imageMode === "upload" ? (file?.preview ?? null) : imageMode === "url" ? imageUrl.trim() : null;

  function pickFile(f: File | null) {
    setError(null);
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    if (f && !(IMAGE_TYPES as readonly string[]).includes(f.type)) {
      setError("Format d'image non pris en charge (GIF, PNG, JPEG ou WebP).");
      return setFile(null);
    }
    if (f && f.size > MAX_IMAGE_BYTES) {
      setError("L'image dépasse 4 Mo.");
      return setFile(null);
    }
    previewRef.current = f && URL.createObjectURL(f);
    setFile(f && { file: f, preview: previewRef.current! });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNameError(null);
    if (!muscleGroup) return setError("Choisis un groupe musculaire.");
    if (!equipment) return setError("Choisis un équipement.");

    const body = new FormData();
    body.set("name", name);
    body.set("muscleGroup", muscleGroup);
    body.set("equipment", equipment);
    body.set("instructions", instructions);
    body.set("imageUrl", imageMode === "url" ? imageUrl.trim() : "");
    if (imageMode === "upload" && file) body.set("image", file.file);

    setSubmitting(true);
    try {
      const res = await fetch("/api/exercises", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message = data.error ?? "La création a échoué. Réessaie.";
        if (res.status === 409) setNameError(message);
        else setError(message);
        return;
      }
      showToast("Exercice créé");
      router.push(`/exercises/${data.exerciseId}`);
      router.refresh();
    } catch {
      setError("Pas de connexion : l'exercice n'a pas été créé.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 pb-8">
      <div className="flex items-center gap-3 pt-4">
        <Link
          href="/exercises"
          className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted"
        >
          <ArrowLeft className="h-4 w-4" /> Retour
        </Link>
      </div>
      <h1 className="mt-3 text-xl font-heading font-bold">Nouvel exercice</h1>

      <form onSubmit={handleSubmit} className="mt-5 space-y-5">
        <div>
          <label className="text-sm font-medium" htmlFor="name">
            Nom
          </label>
          <input
            id="name"
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameError(null);
            }}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? "name-error" : undefined}
            placeholder="Ex. : Pompes diamant"
            className={clsx(
              "mt-1 w-full rounded-lg border bg-surface px-3 py-2.5",
              nameError ? "border-red-500" : "border-border"
            )}
          />
          {nameError && (
            <p id="name-error" className="mt-1 text-sm text-red-500">
              {nameError}
            </p>
          )}
        </div>

        <fieldset>
          <legend className="text-sm font-medium">Groupe musculaire</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {MUSCLE_GROUP_OPTIONS.map((o) => (
              <Chip key={o.value} selected={muscleGroup === o.value} onClick={() => setMuscleGroup(o.value)}>
                {o.label}
              </Chip>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium">Équipement</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {EQUIPMENT_OPTIONS.map((o) => (
              <Chip key={o.value} selected={equipment === o.value} onClick={() => setEquipment(o.value)}>
                {o.label}
              </Chip>
            ))}
          </div>
        </fieldset>

        <div>
          <label className="text-sm font-medium" htmlFor="instructions">
            Instructions
          </label>
          <textarea
            id="instructions"
            rows={5}
            maxLength={2000}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder={"Une étape par ligne\nEx. : Mains rapprochées sous la poitrine"}
            className="mt-1 w-full resize-y rounded-lg border border-border bg-surface px-3 py-2.5"
          />
          <p className="mt-1 text-sm text-muted">Chaque ligne devient une étape numérotée.</p>
        </div>

        <fieldset>
          <legend className="text-sm font-medium">Image ou GIF (optionnel)</legend>
          <div className="mt-2 flex gap-3">
            <ExerciseImage
              src={preview}
              alt=""
              size={80}
              className="h-20 w-20 shrink-0 rounded-lg border border-border object-cover bg-background"
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex gap-1 rounded-full border border-border bg-surface p-1">
                {IMAGE_MODES.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    aria-pressed={imageMode === m.value}
                    onClick={() => setImageMode(m.value)}
                    className={clsx(
                      "flex-1 rounded-full py-1.5 text-sm transition-colors",
                      imageMode === m.value ? "bg-accent text-accent-foreground" : "text-muted"
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {imageMode === "upload" && (
                <input
                  type="file"
                  aria-label="Fichier image"
                  accept={IMAGE_TYPES.join(",")}
                  onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
                  className="w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-accent-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-accent-700"
                />
              )}
              {imageMode === "url" && (
                <input
                  type="url"
                  inputMode="url"
                  aria-label="URL de l'image"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://…"
                  className="w-full rounded-lg border border-border bg-surface px-3 py-2"
                />
              )}
              {imageMode === "none" && (
                <p className="text-sm text-muted">Un visuel par défaut sera affiché.</p>
              )}
            </div>
          </div>
        </fieldset>

        {error && <p className="text-sm text-red-500">{error}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-full bg-accent py-3 font-medium text-accent-foreground active:scale-[0.98] transition-transform disabled:opacity-50"
        >
          {submitting ? "Création…" : "Créer l'exercice"}
        </button>
      </form>
    </div>
  );
}
