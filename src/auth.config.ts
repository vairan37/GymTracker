import type { NextAuthConfig } from "next-auth";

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

      return isLoggedIn;
    },
  },
  providers: [],
} satisfies NextAuthConfig;
