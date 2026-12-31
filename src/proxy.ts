import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

const { auth } = NextAuth(authConfig);

export default auth;

export const config = {
  matcher: [
    "/((?!api/auth|api/signup|api/email-verification/confirm|api/push/fire|api/account/password|login|signup|confirm-email|privacy|manifest.json|icons|media|sw.js|_next/static|_next/image|favicon.ico).*)",
  ],
};
