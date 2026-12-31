"use client";

import { useEffect, useState } from "react";

/** Seconds left, down to 0. Counts to a point in time: a phone locked meanwhile finds it right. */
export function useCountdown(initial = 0) {
  const [left, setLeft] = useState(initial);
  useEffect(() => {
    if (left <= 0) return;
    const end = Date.now() + left * 1000;
    const timer = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restarted by a new wait only, not by each second
  }, [left > 0]);
  return [left, setLeft] as const;
}
