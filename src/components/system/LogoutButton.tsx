"use client";

import { signOut } from "next-auth/react";
import { clearStatsSnapshots } from "@/lib/offline/statsSnapshot";

export function LogoutButton() {
  async function logout() {
    // The next account on this device must never see this one's stats.
    await clearStatsSnapshots().catch(() => {});
    await signOut({ callbackUrl: "/login" });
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
