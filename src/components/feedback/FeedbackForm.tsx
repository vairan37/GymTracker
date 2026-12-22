"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2 } from "lucide-react";
import {
  DESCRIPTION_MAX,
  FEEDBACK_CATEGORIES,
  FEEDBACK_PAGES,
  TITLE_MAX,
  type FeedbackCategorySlug,
  type FeedbackPageSlug,
} from "@/lib/feedback/constants";
import { useOnlineStatus } from "@/lib/offline/useOnlineStatus";

const FIELD = "mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2.5";

/**
 * The feature request form. Online only: a request is not worth an offline
 * queue, so the button waits for the network.
 */
export function FeedbackForm({ initialPage }: { initialPage: FeedbackPageSlug }) {
  const router = useRouter();
  const online = useOnlineStatus();
  const [page, setPage] = useState<FeedbackPageSlug>(initialPage);
  const [category, setCategory] = useState<FeedbackCategorySlug>("improvement");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!online || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page, category, title, description }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(typeof data.error === "string" ? data.error : "L'envoi a échoué. Réessaie.");
        return;
      }
      setSent(true);
    } catch {
      setError("Connexion requise pour envoyer ta demande.");
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <div className="mt-6 flex flex-col items-center rounded-[18px] bg-panel p-6 text-center">
        <CheckCircle2 className="h-10 w-10 text-accent" aria-hidden />
        <p className="mt-3 font-heading text-base font-bold" role="status">
          Merci, ta demande sera étudiée
        </p>
        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={() => router.back()}
            className="rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium"
          >
            Retour
          </button>
          <button
            type="button"
            onClick={() => {
              setTitle("");
              setDescription("");
              setSent(false);
            }}
            className="rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-foreground"
          >
            Autre demande
          </button>
        </div>
      </div>
    );
  }

  const canSubmit = online && !submitting && title.trim() !== "" && description.trim() !== "";

  return (
    <form onSubmit={handleSubmit} className="mt-5 space-y-5 lg:rounded-[18px] lg:bg-panel lg:p-[18px]">
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div>
          <label className="text-sm font-medium" htmlFor="feedback-page">
            Page
          </label>
          <select
            id="feedback-page"
            value={page}
            onChange={(e) => setPage(e.target.value as FeedbackPageSlug)}
            className={FIELD}
          >
            {FEEDBACK_PAGES.map((p) => (
              <option key={p.slug} value={p.slug}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-sm font-medium" htmlFor="feedback-category">
            Catégorie
          </label>
          <select
            id="feedback-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as FeedbackCategorySlug)}
            className={FIELD}
          >
            {FEEDBACK_CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="text-sm font-medium" htmlFor="feedback-title">
          Titre
        </label>
        <input
          id="feedback-title"
          required
          maxLength={TITLE_MAX}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Ex. : Trier mes séances par date"
          className={FIELD}
        />
      </div>

      <div>
        <div className="flex items-baseline justify-between">
          <label className="text-sm font-medium" htmlFor="feedback-description">
            Description
          </label>
          <span className="text-xs text-muted">
            {description.length} / {DESCRIPTION_MAX}
          </span>
        </div>
        <textarea
          id="feedback-description"
          required
          rows={6}
          maxLength={DESCRIPTION_MAX}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Qu'est-ce que tu aimerais pouvoir faire, et pourquoi ?"
          className={`${FIELD} resize-y`}
        />
      </div>

      {error && (
        <p className="text-sm text-red-500" role="alert">
          {error}
        </p>
      )}
      {!online && (
        <p className="text-sm text-muted" role="status">
          Connexion requise pour envoyer ta demande.
        </p>
      )}

      <button
        type="submit"
        disabled={!canSubmit}
        className="w-full rounded-full bg-accent py-3 font-semibold text-accent-foreground disabled:opacity-50 lg:w-auto lg:px-8"
      >
        {submitting ? "Envoi…" : "Envoyer"}
      </button>
    </form>
  );
}
