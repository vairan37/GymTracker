import { cache } from "react";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { prisma } from "@/lib/db";
import { checkCredentials } from "@/lib/server/password";
import { checkToken } from "@/lib/server/sessionToken";

// One query per page, however many of its parts read the session.
const findSessionUser = cache((id: string) =>
  prisma.user.findUnique({ where: { id }, select: { email: true, emailVerified: true, sessionVersion: true } })
);

export const { handlers, auth, signIn } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    // The proxy doesn't do this (it reads the cookie alone): pages and
    // routes do, through src/lib/session.ts.
    async jwt(params) {
      const token = authConfig.callbacks.jwt(params);
      return params.user ? token : checkToken(token, findSessionUser);
    },
  },
  providers: [
    Credentials({
      credentials: {
        email: {},
        password: {},
      },
      authorize: (credentials) => checkCredentials(prisma, credentials),
    }),
  ],
});
