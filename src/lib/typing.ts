/**
 * What a number box shows after a keystroke or a paste: the new text while it
 * can still become a number the box takes, else what it showed before. A
 * computer's keyboard types letters, the phone's keypad doesn't.
 */
export function typeNumber(
  next: string,
  previous: string,
  { max, decimals = 0, half = false }: { max: number; decimals?: number; /** Only ",5" after the comma. */ half?: boolean }
): string {
  const text = next.replace(/\s/g, "").replace(".", ",");
  const [whole, fraction, ...rest] = text.split(",");
  if (rest.length || !/^\d*$/.test(whole + (fraction ?? ""))) return previous;
  if (half) {
    if (fraction && fraction !== "5") return previous;
  } else if (fraction !== undefined && (decimals === 0 || fraction.length > decimals)) return previous;
  return (readNumber(text) ?? 0) > max ? previous : text;
}

/** The number typed, null while there is none ("" or ","). */
export function readNumber(text: string): number | null {
  const normalized = text.replace(",", ".");
  return /\d/.test(normalized) && Number.isFinite(Number(normalized)) ? Number(normalized) : null;
}
