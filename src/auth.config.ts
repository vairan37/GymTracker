import type { NextAuthConfig } from "next-auth";
import { NextResponse } from "next/server";
import { isMuscleSlug } from "@/lib/stats/muscles";

/**
 * /stats/muscles/[muscle] with a slug outside MUSCLE_GROUPS. Checked here
 * because the stats pages stream: a notFound() thrown by the page would
 * come with a 200 status, the headers being sent already.
 */
function isUnknownMusclePath(pathname: string): boolean {
  const match = /^\/stats\/muscles\/([^/]+)\/?$/.exec(pathname);
  if (!match) return false;
  try {
    return !isMuscleSlug(decodeURIComponent(match[1]));
  } catch {
    return true; // malformed escape
  }
}

// Edge-safe half of the Auth.js config: no providers, no Prisma, no bcrypt.
// Used directly by middleware; merged with the Credentials provider in
// src/auth.ts for route handlers and server components.
export const authConfig = {
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  callbacks: {
    authorized({ auth, request }) {
      const isLoggedIn = !!auth?.user;
      const isAuthPage =
        request.nextUrl.pathname === "/login" ||
        request.nextUrl.pathname === "/signup";

      if (isAuthPage) {
        return isLoggedIn ? Response.redirect(new URL("/workouts", request.nextUrl)) : true;
      }

      // A path no route matches: Next serves its 404 page with a real 404 status.
      if (isLoggedIn && isUnknownMusclePath(request.nextUrl.pathname)) {
        return NextResponse.rewrite(new URL("/_introuvable", request.nextUrl));
      }

      return isLoggedIn;
    },
  },
  providers: [],
} satisfies NextAuthConfig;
