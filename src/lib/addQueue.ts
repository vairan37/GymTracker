// Adds run one at a time, each key at most once while waiting: a double
// click adds once, and the server numbers quick successive adds in turn.

export type AddQueue<T> = {
  /** False when this key is already waiting or running. */
  enqueue(value: T): boolean;
  /** Keys waiting or running. */
  pending(): Set<string>;
  /** Resolves once every add queued so far has finished. */
  idle(): Promise<void>;
};

export function createAddQueue<T>(
  run: (value: T) => Promise<void>,
  keyOf: (value: T) => string = String,
  onChange?: (pending: Set<string>) => void
): AddQueue<T> {
  const waiting = new Set<string>();
  let tail: Promise<void> = Promise.resolve();
  const changed = () => onChange?.(new Set(waiting));

  return {
    enqueue(value) {
      const key = keyOf(value);
      if (waiting.has(key)) return false;
      waiting.add(key);
      changed();
      tail = tail
        .then(() => run(value))
        .catch(() => {
          // A failed add (offline…) must not block the next ones.
        })
        .finally(() => {
          waiting.delete(key);
          changed();
        });
      return true;
    },
    pending: () => new Set(waiting),
    idle: () => tail,
  };
}
