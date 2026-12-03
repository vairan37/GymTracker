import { Home, Dumbbell, ChartNoAxesCombined, BookOpen, User, Settings, type LucideIcon } from "lucide-react";
import type { NavItem } from "@/lib/nav";

export const NAV_ICONS: Record<NavItem["icon"], LucideIcon> = {
  home: Home,
  workouts: Dumbbell,
  exercises: BookOpen,
  stats: ChartNoAxesCombined,
  account: User,
  settings: Settings,
};
