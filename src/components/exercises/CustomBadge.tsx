/**
 * Marks a user's own exercise in lists and on its page: « Perso » when they
 * made it, « Market » when they added it from the marketplace.
 */
export function CustomBadge({ market = false }: { market?: boolean }) {
  if (market) {
    return (
      <span className="shrink-0 rounded-full border border-accent px-1.5 py-px font-sans text-[10px] font-semibold uppercase tracking-wide text-accent">
        Market
      </span>
    );
  }
  return (
    <span className="shrink-0 rounded-full bg-accent-100 px-2 py-0.5 font-sans text-[10px] font-semibold uppercase tracking-wide text-accent-700">
      Perso
    </span>
  );
}
