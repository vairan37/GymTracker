"use client";

import { signOut } from "next-auth/react";
import { clearLocalData, pendingCount, syncNow } from "@/lib/offline/sync";
import { clearUserCaches } from "@/lib/offline/cacheNames";
import { clearActiveSession } from "@/lib/resumeSession";
import { stopRest } from "@/lib/restTimer";

export function LogoutButton() {
  async function logout() {
    // Edits not on the server yet stay on this device (outbox, tagged with
    // this account) and are sent at its next sign-in here: say so first.
    if (navigator.onLine) await syncNow();
    const pending = await pendingCount().catch(() => 0);
    if (
      pending > 0 &&
      !window.confirm(
        `${pending} modification(s) ne sont pas encore synchronisées. Elles restent sur cet appareil et seront envoyées à ta prochaine connexion ici. Se déconnecter quand même ?`
      )
    ) {
      return;
    }
    // End the session first, so nothing re-caches this account's pages
    // after the caches are cleared. Offline the request fails: the local
    // data is cleared anyway.
    // While still signed in: the rest notification is cancelled on the server too.
    stopRest();
    await signOut({ redirect: false }).catch(() => {});
    // The next account on this device must never see this one's data.
    await Promise.all([clearLocalData().catch(() => {}), clearUserCaches().catch(() => {})]);
    clearActiveSession();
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
