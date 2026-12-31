import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { authConfig } from "./auth.config";
import { prisma } from "@/lib/db";
import { refreshPendingToken } from "@/lib/server/pendingToken";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  callbacks: {
    ...authConfig.callbacks,
    // A waiting account's session looks at the database each time it is read:
    // the access opens once the link is confirmed, wherever that was, without
    // signing in again. Other sessions cost no query.
    async jwt(params) {
      const token = authConfig.callbacks.jwt(params);
      return token.emailPending ? refreshPendingToken(prisma, token) : token;
    },
  },
  providers: [
    Credentials({
      credentials: {
        email: {},
        password: {},
      },
      async authorize(credentials) {
        const parsed = credentialsSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email },
        });
        if (!user) return null;

        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!valid) return null;

        return { id: user.id, email: user.email, emailPending: !user.emailVerified };
      },
    }),
  ],
});
