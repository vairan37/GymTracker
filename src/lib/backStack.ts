/**
 * The phone's back button / back gesture for the app's overlays (pickers,
 * sheets, dialogs): they are React state, not pages, so without this a back
 * press leaves the whole page behind them.
 *
 * Each open overlay pushes one history entry at the same URL. A back press
 * pops it: if a text field has the focus (the keyboard is up), it only drops
 * the focus and keeps the overlay (entry pushed again); otherwise it closes
 * the topmost overlay. Closed by its own button instead, the overlay takes
 * its entry back. An entry left behind (closed while navigating, or from an
 * earlier load of the page) is stepped over.
 *
 * Overlays are expected to close when the page changes: our topmost entry is
 * then always the current one while an overlay is open.
 *
 * An entry is known by its Navigation API key where there is one (Chrome on
 * Android): Next rewrites history.state on router.refresh()/replace(), which
 * would wipe a mark kept there; the key stays. history.state is the fallback.
 */

type Entry = { id: string; onBack: () => void; released: boolean };

type Win = {
  history: Pick<History, "pushState" | "back" | "go" | "state">;
  navigation?: { currentEntry: { key: string } | null };
  document: { activeElement: Element | null };
  addEventListener: (type: "popstate", fn: () => void) => void;
};

const KEY = "__backClose";

const NOT_TYPING = ["button", "checkbox", "radio", "range", "submit", "reset", "file", "color", "image", "hidden"];

/** A field that brings the keyboard up. */
export function isTyping(el: Element | null): boolean {
  if (!el) return false;
  if (el.tagName === "TEXTAREA" || (el as HTMLElement).isContentEditable) return true;
  if (el.tagName !== "INPUT") return false;
  return !NOT_TYPING.includes(((el as HTMLInputElement).type || "text").toLowerCase());
}

export function createBackStack(win: Win) {
  // Our entries, in history order (pushed and not popped yet).
  const order: Entry[] = [];
  // Popstates we caused ourselves, to let through.
  let ignore = 0;
  let listening = false;
  let flushing = false;
  let n = 0;
  const session = Math.random().toString(36).slice(2, 8);

  const mark = () => (win.history.state as Record<string, unknown> | null)?.[KEY] as string | undefined;
  const stateId = () => win.navigation?.currentEntry?.key ?? mark();
  /** Pushes an entry for `entry` (again, after a keyboard press) and records its id. */
  const push = (entry: Entry) => {
    win.history.pushState({ [KEY]: entry.id }, "");
    entry.id = stateId() ?? entry.id;
  };

  function onPopState() {
    if (ignore > 0) {
      ignore--;
      return;
    }
    const landed = stateId();
    const top = order[order.length - 1];
    if (top && landed !== top.id) {
      // The press popped our top entry.
      order.pop();
      if (!top.released) {
        const focused = win.document.activeElement;
        if (isTyping(focused)) {
          (focused as HTMLElement).blur();
          order.push(top);
          push(top);
          return;
        }
        top.released = true;
        top.onBack();
      }
    }
    if (!landed) return;
    const i = order.findIndex((e) => e.id === landed);
    if (i >= 0 && !order[i].released) return; // an overlay below, still open
    if (i < 0 && !mark()) return; // the page itself
    // A leftover entry: one more step back. That popstate comes through here
    // again, and lands on the page or on a live overlay's entry.
    if (i >= 0) order.splice(i);
    win.history.back();
  }

  // Closings of one render (nested overlays) take their entries back at once:
  // history.back() is async, a second call would still see the first entry.
  function flush() {
    flushing = false;
    const top = order[order.length - 1];
    // A navigation went on top: going back now would undo it. The entries
    // stay, stepped over when a back press lands on them.
    if (!top || stateId() !== top.id) return;
    let k = 0;
    while (order.length && order[order.length - 1].released) {
      order.pop();
      k++;
    }
    if (k > 0) {
      ignore++;
      win.history.go(-k);
    }
  }

  /** Registers an open overlay; returns its release, to call when it closes. */
  function open(onBack: () => void): () => void {
    if (!listening) {
      win.addEventListener("popstate", onPopState);
      listening = true;
    }
    const entry: Entry = { id: `${session}-${++n}`, onBack, released: false };
    order.push(entry);
    push(entry);
    return () => {
      if (entry.released) return; // closed by a back press: its entry is gone
      entry.released = true;
      if (!flushing) {
        flushing = true;
        queueMicrotask(flush);
      }
    };
  }

  return { open, size: () => order.filter((e) => !e.released).length };
}
