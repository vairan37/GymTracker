import { ViewTransition } from "react";

// Templates remount on every top-level route change, so enter/exit fire on
// navigation between tabs. default="none" keeps in-page transitions (filters,
// router.refresh) from cross-fading the whole page.
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="page-enter" exit="page-exit" default="none">
      {children}
    </ViewTransition>
  );
}
