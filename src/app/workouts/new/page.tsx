import { NewWorkoutForm } from "@/components/workouts/NewWorkoutForm";
import { NewWorkoutDesk } from "@/components/workouts/desktop/NewWorkoutDesk";

export default function NewWorkoutPage() {
  // Both trees are rendered and CSS picks one, so a desktop never flashes
  // the phone form before hydration.
  return (
    <>
      <div className="lg:hidden">
        <NewWorkoutForm />
      </div>
      <div className="hidden lg:block">
        <NewWorkoutDesk />
      </div>
    </>
  );
}
