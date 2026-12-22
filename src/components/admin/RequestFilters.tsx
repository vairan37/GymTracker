"use client";

import clsx from "clsx";
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_PAGES,
  FEEDBACK_STATUSES,
  FEEDBACK_STATUS_LABELS,
} from "@/lib/feedback/constants";
import type { FeedbackFilters } from "@/lib/feedback/schema";
import { useUrlParams } from "@/components/exercises/useUrlParams";

const SELECT = "min-w-0 flex-1 rounded-full border border-border bg-surface px-3 py-2 text-sm";

/** Status tabs, then page and category: all in the URL. */
export function RequestFilters({ filters }: { filters: FeedbackFilters }) {
  const { set } = useUrlParams();
  return (
    <div className="mt-4 space-y-3">
      <div className="flex gap-1 rounded-full bg-surface p-1" role="tablist" aria-label="Statut">
        {FEEDBACK_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            role="tab"
            aria-selected={filters.status === s}
            onClick={() => set("status", s === "pending" ? "" : s)}
            className={clsx(
              "flex-1 rounded-full py-1.5 text-sm font-medium",
              filters.status === s ? "bg-accent text-accent-foreground" : "text-muted"
            )}
          >
            {FEEDBACK_STATUS_LABELS[s]}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <select aria-label="Page" value={filters.page ?? ""} onChange={(e) => set("page", e.target.value)} className={SELECT}>
          <option value="">Toutes les pages</option>
          {FEEDBACK_PAGES.map((p) => (
            <option key={p.slug} value={p.slug}>
              {p.label}
            </option>
          ))}
        </select>
        <select
          aria-label="Catégorie"
          value={filters.category ?? ""}
          onChange={(e) => set("category", e.target.value)}
          className={SELECT}
        >
          <option value="">Toutes les catégories</option>
          {FEEDBACK_CATEGORIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {c.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
