/** One headline number in a row of three, with a small caption. */
export function KeyFigure({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-1 font-heading text-lg font-extrabold leading-tight">{value}</p>
      {detail && <p className="mt-0.5 text-[10px] text-muted">{detail}</p>}
    </div>
  );
}
