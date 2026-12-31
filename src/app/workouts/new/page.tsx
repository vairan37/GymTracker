import { requirePageUserId } from "@/lib/session";
import { NewWorkoutPage as NewWorkoutPhone } from "@/components/workouts/NewWorkoutPage";
import { NewWorkoutDesk } from "@/components/workouts/desktop/NewWorkoutDesk";

export default async function NewWorkoutPage() {
  await requirePageUserId();
  // Both trees are rendered and CSS picks one, so a desktop never flashes
  // the phone form before hydration.
  return (
    <>
      <div className="lg:hidden">
        <NewWorkoutPhone />
      </div>
      <div className="hidden lg:block">
        <NewWorkoutDesk />
      </div>
    </>
  );
}
