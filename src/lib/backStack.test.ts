import { describe, expect, it, vi } from "vitest";
import { createBackStack, isTyping } from "./backStack";

/** A history whose back() lands at once and fires popstate, like a browser. */
function fakeWindow({ withNavigation = false } = {}) {
  const entries: unknown[] = [{ __NA: true }];
  const keys = ["k0"];
  let index = 0;
  let listener: (() => void) | null = null;
  const win = {
    navigation: withNavigation
      ? {
          get currentEntry() {
            return { key: keys[index] };
          },
        }
      : undefined,
    history: {
      get state() {
        return entries[index];
      },
      pushState(state: unknown) {
        entries.splice(index + 1);
        keys.splice(index + 1);
        entries.push(state);
        keys.push(`k${keys.length}`);
        index++;
      },
      back() {
        this.go(-1);
      },
      go(delta: number) {
        const next = Math.max(0, index + delta);
        if (next === index) return;
        index = next;
        listener?.();
      },
    },
    document: { activeElement: null as Element | null },
    addEventListener: (_: "popstate", fn: () => void) => {
      listener = fn;
    },
  };
  // A navigation (router.push) on top of the current entry.
  const navigate = () => win.history.pushState({ __NA: true });
  // Next's router.refresh(): the current entry's state rewritten, same entry.
  const refresh = () => {
    entries[index] = { __NA: true };
  };
  return { win, entries, navigate, refresh, index: () => index };
}

const input = (type = "text") => ({ tagName: "INPUT", type, blur: vi.fn() }) as unknown as Element;

describe("backStack", () => {
  it("closes the overlay on back instead of leaving the page", () => {
    const { win, index } = fakeWindow();
    const stack = createBackStack(win);
    const onBack = vi.fn();
    stack.open(onBack);
    expect(index()).toBe(1);
    win.history.back();
    expect(onBack).toHaveBeenCalledOnce();
    expect(index()).toBe(0);
  });

  it("hides the keyboard first, keeping the overlay", () => {
    const { win, index } = fakeWindow();
    const stack = createBackStack(win);
    const onBack = vi.fn();
    stack.open(onBack);
    const field = input("search");
    win.document.activeElement = field;
    win.history.back();
    expect((field as unknown as { blur: () => void }).blur).toHaveBeenCalled();
    expect(onBack).not.toHaveBeenCalled();
    expect(index()).toBe(1);
    win.document.activeElement = null;
    win.history.back();
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("closes nested overlays one at a time", () => {
    const { win } = fakeWindow();
    const stack = createBackStack(win);
    const picker = vi.fn();
    const sheet = vi.fn();
    stack.open(picker);
    stack.open(sheet);
    win.history.back();
    expect(sheet).toHaveBeenCalledOnce();
    expect(picker).not.toHaveBeenCalled();
    win.history.back();
    expect(picker).toHaveBeenCalledOnce();
  });

  it("takes its entry back when closed by its own button", async () => {
    const { win, index } = fakeWindow();
    const stack = createBackStack(win);
    const onBack = vi.fn();
    const release = stack.open(onBack);
    release();
    await Promise.resolve();
    expect(index()).toBe(0);
    expect(onBack).not.toHaveBeenCalled();
    expect(stack.size()).toBe(0);
  });

  it("takes back the entries of nested overlays closed together", async () => {
    const { win, index } = fakeWindow();
    const stack = createBackStack(win);
    const releasePicker = stack.open(vi.fn());
    const releaseDialog = stack.open(vi.fn());
    releaseDialog();
    releasePicker();
    await Promise.resolve();
    expect(index()).toBe(0);
  });

  it("does not undo a navigation made while closing, and skips the entry left behind", async () => {
    const { win, navigate, index } = fakeWindow();
    const stack = createBackStack(win);
    const release = stack.open(vi.fn());
    navigate();
    release();
    await Promise.resolve();
    expect(index()).toBe(2);
    win.history.back(); // lands on the leftover entry, stepped over
    expect(index()).toBe(0);
  });

  it("steps over an entry closed and reopened in the same render (Strict Mode)", async () => {
    const { win, index } = fakeWindow();
    const stack = createBackStack(win);
    const first = vi.fn();
    stack.open(first)();
    const onBack = vi.fn();
    stack.open(onBack);
    await Promise.resolve();
    win.history.back();
    expect(onBack).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
    expect(index()).toBe(0);
  });

  it("steps over an entry from an earlier load of the page", async () => {
    const { win, index } = fakeWindow();
    win.history.pushState({ __backClose: "old-1" });
    win.history.pushState({ __NA: true });
    createBackStack(win).open(vi.fn())(); // only to start listening
    await Promise.resolve();
    expect(index()).toBe(2);
    win.history.back(); // onto the leftover: stepped over
    expect(index()).toBe(0);
  });

  it("still knows its entry after Next rewrote its state (Navigation API key)", async () => {
    const { win, refresh, index } = fakeWindow({ withNavigation: true });
    const stack = createBackStack(win);
    const release = stack.open(vi.fn());
    refresh();
    release();
    await Promise.resolve();
    expect(index()).toBe(0);
  });

  it("closes on back with the Navigation API too", () => {
    const { win, index } = fakeWindow({ withNavigation: true });
    const onBack = vi.fn();
    createBackStack(win).open(onBack);
    win.history.back();
    expect(onBack).toHaveBeenCalledOnce();
    expect(index()).toBe(0);
  });

  it("treats only keyboard fields as typing", () => {
    expect(isTyping(input())).toBe(true);
    expect(isTyping(input("number"))).toBe(true);
    expect(isTyping(input("checkbox"))).toBe(false);
    expect(isTyping({ tagName: "BUTTON" } as Element)).toBe(false);
    expect(isTyping(null)).toBe(false);
  });
});
