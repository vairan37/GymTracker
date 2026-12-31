import type { Metadata } from "next";
import { ForgotPasswordScreen } from "@/components/auth/ForgotPasswordScreen";

export const metadata: Metadata = {
  title: "Mot de passe oublié — GymTracker",
  robots: { index: false },
  referrer: "no-referrer",
};

export default function Page() {
  return <ForgotPasswordScreen />;
}
