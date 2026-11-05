import type { ChangelogEntry } from "@/lib/changelog";

function formatDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
}

export function ChangelogList({ entries }: { entries: ChangelogEntry[] }) {
  return (
    <ol className="flex flex-col gap-5">
      {entries.map((e) => (
        <li key={e.version}>
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="font-heading font-bold">v{e.version}</h3>
            {e.date && <span className="text-xs text-muted">{formatDate(e.date)}</span>}
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm">
            {e.changes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
