import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      /** From ADMIN_EMAILS, for display and the proxy only; never trusted server-side. */
      isAdmin?: boolean;
      /** Signed up, address not confirmed yet (see src/lib/session.ts). */
      emailPending?: boolean;
    } & DefaultSession["user"];
  }

  interface User {
    emailPending?: boolean;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
  }
}
