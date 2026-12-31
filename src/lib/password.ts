import { z } from "zod";

/** The password rules, shared by signup, sign-in and the change of password. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `${PASSWORD_MIN} caractères minimum.`)
  .max(PASSWORD_MAX, `${PASSWORD_MAX} caractères maximum.`);

const matches = (v: { next: string; confirm: string }) => v.next === v.confirm;
const mismatch = { path: ["confirm"], message: "Les deux mots de passe sont différents." };

export const changePasswordSchema = z
  .object({
    current: z.string().min(1, "Entre ton mot de passe actuel.").max(PASSWORD_MAX, "Mot de passe actuel incorrect."),
    next: passwordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.next !== v.current, { path: ["next"], message: "Choisis un mot de passe différent de l'actuel." })
  .refine(matches, mismatch);

/** From an emailed link: the current password isn't asked. */
export const newPasswordSchema = z.object({ next: passwordSchema, confirm: z.string() }).refine(matches, mismatch);
export const resetPasswordSchema = z
  .object({ token: z.string().min(1).max(200), next: passwordSchema, confirm: z.string() })
  .refine(matches, mismatch);

export type PasswordField = "current" | "next" | "confirm";
export type FieldErrors = Partial<Record<PasswordField, string>>;

/** The first message of each field. Never holds what was typed. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if (field === "current" || field === "next" || field === "confirm") errors[field] ??= issue.message;
  }
  return errors;
}
