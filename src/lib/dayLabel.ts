/** Calendar-day arithmetic on `YYYY-MM-DD` strings (no time zone involved). */
function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

const SHORT = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** « Aujourd'hui », « Demain », else « mar. 15 déc. », for a picked day (`YYYY-MM-DD`). */
export function dayLabel(iso: string, todayIso: string): string {
  if (iso === todayIso) return "Aujourd'hui";
  if (iso === addDays(todayIso, 1)) return "Demain";
  const [y, m, d] = iso.split("-").map(Number);
  return SHORT.format(new Date(Date.UTC(y, m - 1, d)));
}
