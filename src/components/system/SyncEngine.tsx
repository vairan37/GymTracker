"use client";

import { useSyncEngine } from "@/lib/offline/useSyncEngine";

/** Mounted once in the root layout so background sync runs app-wide, not just on the active-session screen. */
export function SyncEngine() {
  useSyncEngine();
  return null;
}
