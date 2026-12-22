"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  TITLE_MAX,
  USER_STORY_MAX,
  feedbackCategoryLabel,
  feedbackPageLabel,
  userStorySkeleton,
} from "@/lib/feedback/constants";
import { formatParisDate } from "@/lib/dates";

export type AdminRequest = {
  id: string;
  page: string;
  category: string;
  title: string;
  description: string;
  status: string;
  userStory: string | null;
  notionPageId: string | null;
  notionSyncError: string | null;
  createdAt: Date;
};

const FIELD = "mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";

/** One request: the user's words, then the editable ticket and the review buttons. */
export function RequestCard({ request }: { request: AdminRequest }) {
  const router = useRouter();
  const [title, setTitle] = useState(request.title);
  const [userStory, setUserStory] = useState(request.userStory ?? userStorySkeleton(request.title));
  const [busy, setBusy] = useState<"accept" | "reject" | null>(null);
  const [error, setError] = useState<string | null>(request.notionSyncError);
  // The last Notion send failed: the error is shown and Accepter becomes Réessayer.
  const [notionFailed, setNotionFailed] = useState(request.notionSyncError !== null);
  const pending = request.status === "pending";

  async function review(action: "accept" | "reject") {
    if (busy) return;
    setBusy(action);
    setError(null);
    setNotionFailed(false);
    try {
      const res = await fetch(`/api/admin/feature-requests/${request.id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: action === "accept" ? JSON.stringify({ title, userStory }) : undefined,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(typeof data.error === "string" ? data.error : "L'action a échoué.");
        if (res.status === 502) setNotionFailed(true);
      }
      router.refresh();
    } catch {
      setError("Connexion requise.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="rounded-[18px] bg-panel p-4">
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="rounded-full bg-surface px-2 py-0.5">{feedbackPageLabel(request.page)}</span>
        <span className="rounded-full bg-surface px-2 py-0.5">{feedbackCategoryLabel(request.category)}</span>
        <span className="ml-auto text-muted">
          {formatParisDate(request.createdAt, { day: "numeric", month: "short", year: "numeric" })}
        </span>
      </div>
      <h2 className="mt-2 font-heading text-base font-bold">{request.title}</h2>
      <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{request.description}</p>

      {pending ? (
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <div>
            <label className="text-xs font-medium" htmlFor={`title-${request.id}`}>
              Titre du ticket
            </label>
            <input
              id={`title-${request.id}`}
              maxLength={TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={FIELD}
            />
          </div>
          <div>
            <label className="text-xs font-medium" htmlFor={`story-${request.id}`}>
              User story
            </label>
            <textarea
              id={`story-${request.id}`}
              rows={3}
              maxLength={USER_STORY_MAX}
              value={userStory}
              onChange={(e) => setUserStory(e.target.value)}
              className={`${FIELD} resize-y`}
            />
          </div>
          {error && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-500" role="alert">
              {notionFailed ? "Envoi Notion échoué : " : ""}
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy !== null || !title.trim() || !userStory.trim()}
              onClick={() => review("accept")}
              className="flex-1 rounded-full bg-accent py-2.5 text-sm font-semibold text-accent-foreground disabled:opacity-50"
            >
              {busy === "accept" ? "Envoi…" : notionFailed ? "Réessayer" : "Accepter"}
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => review("reject")}
              className="flex-1 rounded-full border border-border bg-surface py-2.5 text-sm font-medium disabled:opacity-50"
            >
              {busy === "reject" ? "…" : "Refuser"}
            </button>
          </div>
        </div>
      ) : (
        request.userStory && (
          <p className="mt-3 border-t border-border pt-3 text-sm">
            <span className="font-medium">User story : </span>
            {request.userStory}
          </p>
        )
      )}
    </article>
  );
}
