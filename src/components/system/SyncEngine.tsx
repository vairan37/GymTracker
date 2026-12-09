"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useSyncEngine } from "@/lib/offline/useSyncEngine";
import { syncNow } from "@/lib/offline/sync";

/**
 * Mounted once in the root layout so background sync runs app-wide. The
 * session checked online stays valid on the device: offline, nothing here
 * signs the user out. Signing in again (after an expiry) resumes the sync,
 * outbox included.
 */
export function SyncEngine() {
  useSyncEngine();
  const { status } = useSession();
  useEffect(() => {
    if (status === "authenticated") void syncNow();
  }, [status]);
  return null;
}
