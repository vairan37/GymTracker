import type { Metadata } from "next";
import { ConfirmEmailScreen } from "@/components/auth/ConfirmEmailScreen";

export const metadata: Metadata = {
  title: "Confirmer mon e-mail — GymTracker",
  robots: { index: false },
  referrer: "no-referrer",
};

export default function ConfirmEmailPage() {
  return <ConfirmEmailScreen />;
}
