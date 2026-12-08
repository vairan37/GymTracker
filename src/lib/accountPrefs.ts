import { z } from "zod";
import { isSecondaryColor } from "@/lib/theme";

export const HEIGHT_MIN_CM = 100;
export const HEIGHT_MAX_CM = 250;

/** What `PATCH /api/account` accepts besides the pseudo (which has its own rules). */
export const prefsPatchSchema = z.object({
  units: z.enum(["kg", "lb"]).optional(),
  weeklyGoal: z.number().int().min(1).max(7).optional(),
  secondaryColor: z.string().refine(isSecondaryColor).optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
  bodyWeightKg: z.number().min(0).nullable().optional(),
  heightCm: z.number().int().min(HEIGHT_MIN_CM).max(HEIGHT_MAX_CM).nullable().optional(),
  weightStepKg: z.number().min(0.1).max(25).optional(),
  restSeconds: z.number().int().min(0).max(600).optional(),
});
