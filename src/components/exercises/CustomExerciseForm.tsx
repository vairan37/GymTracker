"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ArrowLeft } from "lucide-react";
import { useToast } from "@/components/system/ToastProvider";
import { ExerciseImage } from "@/components/exercises/ExerciseImage";
import { DesktopTopBar } from "@/components/desktop/DesktopTopBar";
import { MUSCLE_GROUPS } from "@/lib/stats";
import type { EquipmentGroupKey } from "@/lib/stats/equipment";
import {
  EQUIPMENT_OPTIONS,
  EQUIPMENT_VALUE,
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MUSCLE_GROUP_OPTIONS,
} from "@/lib/customExercises";

type ImageMode = "none" | "upload" | "url";

/** The exercise being edited; absent when creating one. */
export type CustomExerciseInitial = {
  exerciseId: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  instructions: string;
  imageUrl: string | null;
  imageKind: string | null;
};

function isHttpUrl(value: string) {
  try {
    return /^https?:$/.test(new URL(value).protocol);
  } catch {
    return false;
  }
}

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

export function CustomExerciseForm({ initial }: { initial?: CustomExerciseInitial }) {
  const router = useRouter();
  const showToast = useToast();
  const editing = initial != null;
  // An uploaded picture already stored, kept unless a new file replaces it.
  const keptUpload = initial?.imageKind === "upload" ? initial.imageUrl : null;
  const [name, setName] = useState(initial?.name ?? "");
  const [muscleGroup, setMuscleGroup] = useState<string | null>(initial?.muscleGroup ?? null);
  const [equipment, setEquipment] = useState<string | null>(initial?.equipment ?? null);
  const [instructions, setInstructions] = useState(initial?.instructions ?? "");
  const [imageMode, setImageMode] = useState<ImageMode>(
    !initial?.imageUrl ? "none" : initial.imageKind === "upload" ? "upload" : "url"
  );
  const [file, setFile] = useState<{ file: File; preview: string } | null>(null);
  const [imageUrl, setImageUrl] = useState(initial?.imageKind === "url" ? (initial.imageUrl ?? "") : "");
  // Whether each pasted URL loaded as an image. Kept per URL: the preview
  // doesn't retry a URL that already failed, so it won't report it twice.
  const [urlChecks, setUrlChecks] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // The object URL previewing the picked file, released when replaced or on unmount.
  const previewRef = useRef<string | null>(null);
  useEffect(() => () => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
  }, []);

  const trimmedUrl = imageUrl.trim();
  const urlValid = isHttpUrl(trimmedUrl);
  const urlStatus: "empty" | "invalid" | "checking" | "ok" | "broken" = !trimmedUrl
    ? "empty"
    : !urlValid
      ? "invalid"
      : !(trimmedUrl in urlChecks)
        ? "checking"
        : urlChecks[trimmedUrl]
          ? "ok"
          : "broken";

  const preview =
    imageMode === "upload"
      ? (file?.preview ?? keptUpload)
      : imageMode === "url" && urlValid
        ? trimmedUrl
        : null;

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

  function dropFile(e: React.DragEvent) {
    const f = e.dataTransfer.files?.[0];
    if (!f) return;
    e.preventDefault();
    setImageMode("upload");
    pickFile(f);
  }

  const backHref = editing ? `/exercises/${initial.exerciseId}` : "/exercises";
  // The preview shows what will be stored, as the library prints it (e.g. « triceps · barbell »).
  const previewTarget = MUSCLE_GROUPS.find((g) => g.slug === muscleGroup)?.targets[0];
  const previewEquipment = equipment ? EQUIPMENT_VALUE[equipment as EquipmentGroupKey] : undefined;
  const submitLabel = submitting ? (editing ? "Enregistrement…" : "Création…") : editing ? "Enregistrer" : "Créer l'exercice";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNameError(null);
    if (!muscleGroup) return setError("Choisis un groupe musculaire.");
    if (!equipment) return setError("Choisis un équipement.");
    if (imageMode === "upload" && !file && !keptUpload) return setError("Choisis un fichier image, ou passe sur « Aucune ».");
    if (imageMode === "url") {
      if (urlStatus === "empty") return setError("Colle l'URL de l'image, ou passe sur « Aucune ».");
      if (urlStatus === "invalid") return setError("L'URL de l'image doit commencer par http:// ou https://.");
      if (urlStatus === "broken") return setError("L'image à cette URL ne se charge pas. Corrige le lien ou choisis une autre option.");
    }

    const body = new FormData();
    body.set("name", name);
    body.set("muscleGroup", muscleGroup);
    body.set("equipment", equipment);
    body.set("instructions", instructions);
    body.set("imageUrl", imageMode === "url" ? trimmedUrl : "");
    body.set("imageAction", imageMode === "upload" && !file ? "keep" : imageMode);
    if (imageMode === "upload" && file) body.set("image", file.file);

    setSubmitting(true);
    try {
      const res = await fetch(editing ? `/api/exercises/${initial.exerciseId}` : "/api/exercises", {
        method: editing ? "PATCH" : "POST",
        body,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message = data.error ?? (editing ? "La modification a échoué. Réessaie." : "La création a échoué. Réessaie.");
        if (res.status === 409) setNameError(message);
        else setError(message);
        return;
      }
      showToast(editing ? "Exercice modifié" : "Exercice créé");
      router.push(`/exercises/${data.exerciseId}`);
      router.refresh();
    } catch {
      setError(editing ? "Pas de connexion : l'exercice n'a pas été modifié." : "Pas de connexion : l'exercice n'a pas été créé.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 pb-8 lg:flex lg:max-w-none lg:flex-col lg:gap-4 lg:px-0 lg:pb-0">
      {/* Desktop: title and Annuler / Enregistrer in the top bar; the phone keeps « Retour » and the button at the bottom. */}
      <div className="hidden lg:block">
        <DesktopTopBar
          title={editing ? "Modifier l'exercice" : "Créer un exercice"}
          subtitle="Il n'apparaîtra que pour toi"
          actions={
            <>
              <Link href={backHref} className="rounded-btn bg-panel px-4 py-2.5 text-sm font-semibold">
                Annuler
              </Link>
              <button
                type="submit"
                form="custom-exercise-form"
                disabled={submitting}
                className="rounded-btn bg-accent px-4 py-2.5 text-sm font-semibold text-accent-foreground disabled:opacity-50"
              >
                {submitting ? "Enregistrement…" : "Enregistrer"}
              </button>
            </>
          }
        />
      </div>
      <div className="flex items-center gap-3 pt-4 lg:hidden">
        <Link
          href={backHref}
          className="flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-sm text-muted"
        >
          <ArrowLeft className="h-4 w-4" /> Retour
        </Link>
      </div>
      <h1 className="mt-3 text-xl font-heading font-bold lg:hidden">{editing ? "Modifier l'exercice" : "Nouvel exercice"}</h1>

      <form
        id="custom-exercise-form"
        onSubmit={handleSubmit}
        className="mt-5 space-y-5 lg:mt-0 lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start lg:gap-4 lg:space-y-0"
      >
        <div className="min-w-0 space-y-5 lg:rounded-[18px] lg:bg-panel lg:p-[18px]">
        <h2 className="hidden text-sm font-semibold lg:block">Informations</h2>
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

        <fieldset onDragOver={(e) => e.preventDefault()} onDrop={dropFile}>
          <legend className="text-sm font-medium">Image ou GIF (optionnel)</legend>
          <div className="mt-2 flex gap-3">
            <ExerciseImage
              src={preview}
              alt=""
              size={80}
              className="h-20 w-20 shrink-0 rounded-lg border border-border object-cover bg-background"
              onLoad={imageMode === "url" ? () => setUrlChecks((c) => ({ ...c, [trimmedUrl]: true })) : undefined}
              onError={imageMode === "url" ? () => setUrlChecks((c) => ({ ...c, [trimmedUrl]: false })) : undefined}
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
                <p className="hidden rounded-[12px] border-2 border-dashed border-border px-3 py-3 text-center text-xs text-muted lg:block">
                  Glisse une image ici ou clique pour choisir un fichier
                </p>
              )}
              {imageMode === "upload" && (
                <input
                  type="file"
                  aria-label="Fichier image"
                  accept={IMAGE_TYPES.join(",")}
                  onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
                  className="w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-accent-100 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-accent-700"
                />
              )}
              {imageMode === "upload" && keptUpload && !file && (
                <p className="text-sm text-muted">L&apos;image actuelle est conservée si tu ne choisis pas de fichier.</p>
              )}
              {imageMode === "url" && (
                <input
                  type="url"
                  inputMode="url"
                  aria-label="URL de l'image"
                  value={imageUrl}
                  onChange={(e) => {
                    setImageUrl(e.target.value);
                    setError(null);
                  }}
                  placeholder="https://…"
                  aria-invalid={urlStatus === "invalid" || urlStatus === "broken" ? true : undefined}
                  aria-describedby="image-url-status"
                  className={clsx(
                    "w-full rounded-lg border bg-surface px-3 py-2",
                    urlStatus === "invalid" || urlStatus === "broken" ? "border-red-500" : "border-border"
                  )}
                />
              )}
              {imageMode === "url" && urlStatus !== "empty" && urlStatus !== "ok" && (
                <p
                  id="image-url-status"
                  role={urlStatus === "checking" ? undefined : "alert"}
                  className={clsx("text-sm", urlStatus === "checking" ? "text-muted" : "text-red-500")}
                >
                  {urlStatus === "checking"
                    ? "Chargement de l'image…"
                    : urlStatus === "invalid"
                      ? "L'URL doit commencer par http:// ou https://."
                      : "Aucune image à cette adresse. Colle le lien direct de l'image (clic droit sur l'image → « Copier l'adresse de l'image »)."}
                </p>
              )}
              {imageMode === "none" && (
                <p className="text-sm text-muted">Un visuel par défaut sera affiché.</p>
              )}
            </div>
          </div>
        </fieldset>

        {error && <p className="text-sm text-red-500">{error}</p>}
        </div>

        {/* Desktop only: the row as the library and the editor's catalogue will show it, live. */}
        <aside className="sticky top-4 hidden rounded-[18px] bg-panel p-[18px] lg:block">
          <h2 className="text-sm font-semibold">Aperçu</h2>
          <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-surface p-2 text-[13px]">
            <ExerciseImage src={preview} alt="" size={36} className="h-9 w-9 shrink-0 rounded-[9px] bg-background object-cover" />
            <div className="min-w-0 flex-1">
              <div className={clsx("truncate font-medium", !name.trim() && "text-muted")}>
                {name.trim() || "Nom de l'exercice"}
              </div>
              <small className="block truncate text-[11px] text-muted">
                {previewTarget ?? "muscle"} · {previewEquipment ?? "équipement"}
              </small>
            </div>
          </div>
          <p className="mt-3 text-xs text-muted">
            C&apos;est ainsi qu&apos;il apparaîtra dans la bibliothèque et dans le catalogue de l&apos;éditeur de séance.
          </p>
        </aside>

        <button
          type="submit"
          disabled={submitting}
          className="w-full lg:hidden rounded-full bg-accent py-3 font-medium text-accent-foreground active:scale-[0.98] transition-transform disabled:opacity-50"
        >
          {submitLabel}
        </button>
      </form>
    </div>
  );
}
