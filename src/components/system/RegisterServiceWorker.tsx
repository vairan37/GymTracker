"use client";

import { useEffect } from "react";

// Only registered in production: in dev, a cached service worker fighting
// Turbopack's HMR is far more confusing than just not having one.
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    // skipWaiting + clientsClaim (see sw.ts) hand control of future requests
    // to a newly installed worker immediately, but an already-open tab keeps
    // whatever HTML/JS it already loaded — reload once so it picks up the
    // matching assets instead of hydrating stale markup against a fresh
    // server response (or vice versa).
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloaded) return;
      // Opened by an emailed link, often on a first visit: a reload would
      // lose the token, gone from the address bar, and what was typed.
      if (["/confirm-email", "/reset-password"].includes(window.location.pathname)) return;
      reloaded = true;
      window.location.reload();
    });

    navigator.serviceWorker.register("/sw.js").catch((err) => {
      console.error("Service worker registration failed", err);
    });
  }, []);

  return null;
}
