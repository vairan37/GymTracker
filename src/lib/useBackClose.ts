"use client";

import { useEffect, useRef } from "react";
import { createBackStack } from "./backStack";

let stack: ReturnType<typeof createBackStack> | null = null;

/**
 * While `open`, the phone's back button closes this overlay (after hiding the
 * keyboard first, if a field is focused) instead of leaving the page.
 */
export function useBackClose(open: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    stack ??= createBackStack(window);
    return stack.open(() => onCloseRef.current());
  }, [open]);
}
