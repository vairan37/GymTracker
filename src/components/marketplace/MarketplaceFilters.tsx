"use client";

import { useEffect, useState } from "react";
import { useUrlParams } from "@/components/exercises/useUrlParams";
import { MUSCLE_GROUP_OPTIONS, EQUIPMENT_OPTIONS } from "@/lib/customExercises";

function Select({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="shrink-0 rounded-full border border-border bg-surface px-3 py-2 text-sm"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** Search, muscle group, equipment and sort of the marketplace, kept in the URL. */
export function MarketplaceFilters({ layout = "bar" }: { layout?: "bar" | "column" }) {
  const { get, set, pathname, router } = useUrlParams();
  const [q, setQ] = useState(get("q"));

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (q !== get("q")) set("q", q);
    }, 300);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const filtered = ["muscleGroup", "equipment"].some((k) => get(k));
  const selects = (
    <>
      <Select
        label="Groupe musculaire"
        value={get("muscleGroup")}
        onChange={(v) => set("muscleGroup", v)}
        options={[{ value: "", label: "Groupe" }, ...MUSCLE_GROUP_OPTIONS]}
      />
      <Select
        label="Équipement"
        value={get("equipment")}
        onChange={(v) => set("equipment", v)}
        options={[{ value: "", label: "Équipement" }, ...EQUIPMENT_OPTIONS]}
      />
      <Select
        label="Tri"
        value={get("sort") === "recent" ? "recent" : ""}
        onChange={(v) => set("sort", v)}
        options={[
          { value: "", label: "Populaires" },
          { value: "recent", label: "Récents" },
        ]}
      />
      {filtered && (
        <button
          type="button"
          onClick={() => router.replace(q ? `${pathname}?q=${encodeURIComponent(q)}` : pathname)}
          className="shrink-0 rounded-full border border-border px-3 py-2 text-sm text-muted"
        >
          Réinitialiser
        </button>
      )}
    </>
  );

  const search = (
    <input
      type="search"
      value={q}
      onChange={(e) => setQ(e.target.value)}
      placeholder="Rechercher…"
      aria-label="Rechercher un exercice publié"
      className="w-full rounded-full border border-border bg-surface px-4 py-2.5 text-base"
    />
  );

  if (layout === "column") {
    return (
      <div className="flex flex-col gap-3 [&_select]:w-full">
        {search}
        {selects}
      </div>
    );
  }
  return (
    <div className="sticky top-[calc(env(safe-area-inset-top)+var(--island-room,0px))] z-10 space-y-2 bg-background/95 pb-2 pt-3 backdrop-blur">
      {search}
      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">{selects}</div>
    </div>
  );
}
