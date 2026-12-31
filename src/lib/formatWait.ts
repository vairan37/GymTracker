/** A delay before trying again: "45 s", or "12 min" from a minute and a half. */
export function formatWait(seconds: number): string {
  return seconds < 90 ? `${seconds} s` : `${Math.ceil(seconds / 60)} min`;
}
