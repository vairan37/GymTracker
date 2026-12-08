import { prisma } from "@/lib/db";
import { NewWorkoutForm } from "@/components/workouts/NewWorkoutForm";
import { NewWorkoutDesk } from "@/components/workouts/desktop/NewWorkoutDesk";

export default async function NewWorkoutPage() {
  const bodyParts = await prisma.exercise.findMany({
    distinct: ["bodyPart"],
    select: { bodyPart: true },
    orderBy: { bodyPart: "asc" },
  });

  // Both trees are rendered and CSS picks one, so a desktop never flashes
  // the phone form before hydration.
  return (
    <>
      <div className="lg:hidden">
        <NewWorkoutForm />
      </div>
      <div className="hidden lg:block">
        <NewWorkoutDesk bodyParts={bodyParts.map((b) => b.bodyPart)} />
      </div>
    </>
  );
}
