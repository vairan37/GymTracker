"use client";

import { signOut } from "next-auth/react";

export function LogoutButton() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: "/login" })}
      className="mt-4 w-full rounded-full border border-border bg-surface py-3 font-medium"
    >
      Se déconnecter
    </button>
  );
}
