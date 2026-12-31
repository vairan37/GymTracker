import { cache } from "react";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { prisma } from "@/lib/db";
import { limitCode, type LoginLimit } from "@/lib/loginLimit";
import { ipHashOf } from "@/lib/server/emailLinks";
import { logIn } from "@/lib/server/loginAttempts";
import { checkToken } from "@/lib/server/sessionToken";

// One query per page, however many of its parts read the session.
const findSessionUser = cache((id: string) =>
  prisma.user.findUnique({ where: { id }, select: { email: true, emailVerified: true, sessionVersion: true } })
);

class LoginLimited extends CredentialsSignin {
  constructor(limit: LoginLimit) {
    super();
    this.code = limitCode(limit);
  }
}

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
      async authorize(credentials, request) {
        const result = await logIn(prisma, credentials, ipHashOf(request.headers));
        if (result.ok) return result.user;
        if (result.limit) throw new LoginLimited(result.limit);
        return null;
      },
    }),
  ],
});
