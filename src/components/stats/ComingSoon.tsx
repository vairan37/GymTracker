import { Construction } from "lucide-react";
import { EmptyState } from "./EmptyState";

/** Placeholder for a stats section not built yet. */
export function ComingSoon({ step }: { step: number }) {
  return <EmptyState icon={Construction} message="Bientôt disponible" detail={`Cette section arrive à l'étape ${step}.`} />;
}
