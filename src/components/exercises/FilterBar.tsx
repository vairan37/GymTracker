"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useState, useTransition, useEffect } from "react";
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
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();
  const [q, setQ] = useState(searchParams.get("q") ?? "");

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams.toString());
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    startTransition(() => {
      router.push(`${pathname}?${next.toString()}`);
    });
  }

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
    <div className="sticky top-[env(safe-area-inset-top)] z-10 space-y-2 bg-background/95 backdrop-blur pb-2 pt-3">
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
            onClick={() => router.push(pathname)}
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
