/** Derives a display name and initials from an email local-part (no separate name field on User). */
export function nameFromEmail(email: string): { name: string; initials: string } {
  const local = email.split("@")[0];
  const words = local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1));

  const name = words.length > 0 ? words.join(" ") : email;
  const initials =
    words.length >= 2
      ? (words[0][0] + words[1][0]).toUpperCase()
      : name.slice(0, 2).toUpperCase();

  return { name, initials };
}
