"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { nameFromEmail } from "@/lib/user";

/** Initials of the signed-in user, linking to Profil; an empty circle until the session loads. */
export function UserAvatar() {
  const { data } = useSession();
  const email = data?.user?.email;
  const initials = email ? nameFromEmail(email).initials : "";
  return (
    <Link
      href="/account"
      aria-label="Profil"
      className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-panel text-[13px] font-bold"
    >
      {initials}
    </Link>
  );
}
