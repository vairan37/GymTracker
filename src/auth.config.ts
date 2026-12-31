import type { NextAuthConfig } from "next-auth";
import { NextResponse } from "next/server";
import { isMuscleSlug } from "@/lib/stats/muscles";
import { isAdminEmail } from "@/lib/admin";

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

      // An API call without a session (expired while the app was offline):
      // a 401 the sync engine understands, not a redirect to the login page.
      if (!isLoggedIn && request.nextUrl.pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "unauthorized" }, { status: 401 });
      }

      // Signed up, address not confirmed yet: only the waiting screen and its
      // routes. From the session cookie alone, so it can lag behind (the
      // waiting screen renews it); requireUserId() checks again.
      const isPending = auth?.user?.emailPending === true;
      const pathname = request.nextUrl.pathname;
      if (isLoggedIn && isPending) {
        if (pathname === "/verify-email" || pathname.startsWith("/api/email-verification/")) return true;
        return pathname.startsWith("/api/")
          ? NextResponse.json({ error: "email-unverified" }, { status: 403 })
          : NextResponse.redirect(new URL("/verify-email", request.nextUrl));
      }

      // Admin pages and routes: a 404 for anyone else, so they do not show up.
      // Only a first barrier (the proxy does not run under `next dev`): every
      // admin page and route checks again with requireAdmin().
      const path = request.nextUrl.pathname;
      if (isLoggedIn && !auth.user?.isAdmin && (path === "/admin" || path.startsWith("/admin/"))) {
        return NextResponse.rewrite(new URL("/_introuvable", request.nextUrl));
      }
      if (isLoggedIn && !auth.user?.isAdmin && path.startsWith("/api/admin/")) {
        return NextResponse.json({ error: "not_found" }, { status: 404 });
      }

      // A path no route matches: Next serves its 404 page with a real 404 status.
      if (isLoggedIn && isUnknownMusclePath(request.nextUrl.pathname)) {
        return NextResponse.rewrite(new URL("/_introuvable", request.nextUrl));
      }

      return isLoggedIn;
    },
    jwt({ token, user }) {
      if (user) {
        if (user.id) token.id = user.id;
        // Absent from sessions created before the check: never blocked.
        if (user.emailPending) token.emailPending = true;
        if (user.sessionVersion) token.sessionVersion = user.sessionVersion;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && typeof token.id === "string") session.user.id = token.id;
      // For the UI and the proxy only: requireAdmin() reads the email from the database.
      if (session.user) session.user.isAdmin = isAdminEmail(token.email);
      if (session.user) session.user.emailPending = token.emailPending === true;
      if (session.user) session.user.sessionVersion = typeof token.sessionVersion === "number" ? token.sessionVersion : 0;
      return session;
    },
  },
  providers: [],
} satisfies NextAuthConfig;
