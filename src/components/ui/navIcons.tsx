import { Home, Dumbbell, ChartNoAxesCombined, BookOpen, User, Settings, Store, type LucideIcon } from "lucide-react";
import type { NavItem } from "@/lib/nav";

export const NAV_ICONS: Record<NavItem["icon"], LucideIcon> = {
  home: Home,
  workouts: Dumbbell,
  exercises: BookOpen,
  marketplace: Store,
  stats: ChartNoAxesCombined,
  account: User,
  settings: Settings,
};
