"use client";

import { signOut } from "next-auth/react";
import { clearStatsSnapshots } from "@/lib/offline/statsSnapshot";
import { clearUserCaches } from "@/lib/offline/cacheNames";

export function LogoutButton() {
  async function logout() {
    // End the session first, so nothing re-caches this account's pages
    // after the caches are cleared. Offline the request fails: the local
    // data is cleared anyway.
    await signOut({ redirect: false }).catch(() => {});
    // The next account on this device must never see this one's data.
    await Promise.all([clearStatsSnapshots().catch(() => {}), clearUserCaches().catch(() => {})]);
    // A full load, not router.push: it also drops the router's in-memory
    // cache of this account's pages.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/login");
  }

  return (
    <button
      type="button"
      onClick={logout}
      className="mt-4 w-full rounded-full border border-border bg-surface py-3 font-medium"
    >
      Se déconnecter
    </button>
  );
}
