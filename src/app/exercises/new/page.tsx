import { redirect } from "next/navigation";
import { requireUserId } from "@/lib/session";
import { CustomExerciseForm } from "@/components/exercises/CustomExerciseForm";

export default async function NewExercisePage() {
  if (!(await requireUserId())) redirect("/login");
  return <CustomExerciseForm />;
}
