"use client";

import { useEffect } from "react";

// Only registered in production: in dev, a cached service worker fighting
// Turbopack's HMR is far more confusing than just not having one.
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.error("Service worker registration failed", err);
    });
  }, []);

  return null;
}
