import type { Metadata } from "next";
import { ResetPasswordScreen } from "@/components/auth/ResetPasswordScreen";

export const metadata: Metadata = {
  title: "Nouveau mot de passe — GymTracker",
  robots: { index: false },
  referrer: "no-referrer",
};

export default function Page() {
  return <ResetPasswordScreen />;
}
