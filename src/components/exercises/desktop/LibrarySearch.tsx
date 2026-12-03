"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { useUrlParams } from "../useUrlParams";

/** The top bar's search: the `q` filter, debounced like the phone's. */
export function LibrarySearch({ total }: { total: number }) {
  const { get, set } = useUrlParams();
  const current = get("q");
  const [q, setQ] = useState(current);

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (q !== current) set("q", q);
    }, 300);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  return (
    <label className="flex w-[320px] items-center gap-2 rounded-btn bg-panel px-3.5 py-2.5 text-sm max-xl:w-[280px]">
      <Search className="h-4 w-4 shrink-0 text-muted" />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={`Rechercher parmi ${new Intl.NumberFormat("fr-FR").format(total)} exercices…`}
        aria-label="Rechercher un exercice"
        className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
      />
    </label>
  );
}
