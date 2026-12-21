"use client";

import { useState, useEffect } from "react";
import { useUrlParams } from "./useUrlParams";
import clsx from "clsx";

type FilterBarProps = {
  categories: string[];
  equipments: string[];
  targets: string[];
};

function FilterSelect({
  label,
  paramKey,
  options,
  value,
  onChange,
}: {
  label: string;
  paramKey: string;
  options: string[];
  value: string;
  onChange: (key: string, value: string) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(paramKey, e.target.value)}
      className="shrink-0 rounded-full border border-border bg-surface px-3 py-2 text-sm capitalize"
    >
      <option value="">{label}</option>
      {options.map((opt) => (
        <option key={opt} value={opt} className="capitalize">
          {opt}
        </option>
      ))}
    </select>
  );
}

export function FilterBar({ categories, equipments, targets }: FilterBarProps) {
  const { set: updateParam, searchParams, pathname, router } = useUrlParams();
  const [q, setQ] = useState(searchParams.get("q") ?? "");

  // Debounce the free-text search so we don't push a nav on every keystroke.
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (q !== (searchParams.get("q") ?? "")) {
        updateParam("q", q);
      }
    }, 300);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const hasFilters = ["category", "equipment", "target"].some((k) =>
    searchParams.get(k)
  );

  return (
    <div className="sticky top-[calc(env(safe-area-inset-top)+var(--island-room,0px))] z-10 space-y-2 bg-background/95 backdrop-blur pb-2 pt-3">
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Rechercher un exercice..."
        className="w-full rounded-full border border-border bg-surface px-4 py-2.5 text-base"
      />
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        <FilterSelect
          label="Catégorie"
          paramKey="category"
          options={categories}
          value={searchParams.get("category") ?? ""}
          onChange={updateParam}
        />
        <FilterSelect
          label="Équipement"
          paramKey="equipment"
          options={equipments}
          value={searchParams.get("equipment") ?? ""}
          onChange={updateParam}
        />
        <FilterSelect
          label="Muscle ciblé"
          paramKey="target"
          options={targets}
          value={searchParams.get("target") ?? ""}
          onChange={updateParam}
        />
        {hasFilters && (
          <button
            onClick={() => router.replace(pathname)}
            className={clsx(
              "shrink-0 rounded-full border border-border px-3 py-2 text-sm text-muted"
            )}
          >
            Réinitialiser
          </button>
        )}
      </div>
    </div>
  );
}
