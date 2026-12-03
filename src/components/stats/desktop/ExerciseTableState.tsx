"use client";

import { createContext, useContext, useMemo, useState } from "react";
import { DEFAULT_EXERCISE_TABLE_SORT, type ExerciseTableSort } from "@/lib/stats";

type ExerciseTableState = {
  query: string;
  setQuery: (q: string) => void;
  muscle: string;
  setMuscle: (m: string) => void;
  equipment: string;
  setEquipment: (e: string) => void;
  sort: ExerciseTableSort;
  setSort: (s: ExerciseTableSort) => void;
};

const Context = createContext<ExerciseTableState | null>(null);

/**
 * The desktop exercise table's search, filters and sort. Held by the stats
 * layout, so picking another exercise (a new page) keeps them.
 */
export function ExerciseTableStateProvider({ children }: { children: React.ReactNode }) {
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState("");
  const [equipment, setEquipment] = useState("");
  const [sort, setSort] = useState<ExerciseTableSort>(DEFAULT_EXERCISE_TABLE_SORT);
  const value = useMemo(
    () => ({ query, setQuery, muscle, setMuscle, equipment, setEquipment, sort, setSort }),
    [query, muscle, equipment, sort]
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useExerciseTableState(): ExerciseTableState {
  const ctx = useContext(Context);
  if (!ctx) throw new Error("useExerciseTableState must be used inside <ExerciseTableStateProvider>");
  return ctx;
}
