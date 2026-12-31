"use client";

import { useState } from "react";
import { Download } from "lucide-react";

/** Downloads the account's data as the server has it (JSON). */
export function ExportButton({ disabled }: { disabled: boolean }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/account/export", { cache: "no-store" });
      if (!res.ok) throw new Error(`export ${res.status}`);
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "gymtracker.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={download}
        disabled={disabled || busy}
        className="flex w-full items-center justify-center gap-2 rounded-full border border-border py-3 font-medium disabled:opacity-50"
      >
        <Download aria-hidden className="h-4 w-4" />
        {busy ? "Préparation..." : "Télécharger mes données"}
      </button>
      <p role="alert" className="mt-2 text-sm text-red-500 empty:hidden">
        {failed && "Le fichier n'a pas pu être préparé. Réessaie dans un instant."}
      </p>
    </div>
  );
}
