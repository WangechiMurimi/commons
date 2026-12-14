import { z } from "zod";
import type { ZodError } from "zod";

export const EmailSchema = z
  .string()
  .trim()
  .min(1, "Email is required")
  .pipe(z.email("Enter a valid email address"));

// Not trimmed: leading/trailing spaces can be part of a real password.
export const PasswordSchema = z
  .string()
  .min(1, "Password is required")
  .pipe(z.string().min(8, "Password must be at least 8 characters"));

export const SignInSchema = z.object({
  email: EmailSchema,
  password: PasswordSchema,
});

export type SignIn = z.infer<typeof SignInSchema>;

// Same rules as sign-in for now; a name joins it when profiles come from Supabase.
export const SignUpSchema = SignInSchema;

export type SignUp = z.infer<typeof SignUpSchema>;

export const NewPasswordSchema = z.object({ password: PasswordSchema });

export const SessionSchema = z.object({
  userId: z.string().min(1),
  email: z.email(),
});

export type Session = z.infer<typeof SessionSchema>;

export type CredentialErrors = { email?: string; password?: string };

/** The first message for each credential field, for showing beside its input. */
export function credentialErrors(error: ZodError): CredentialErrors {
  const errors: CredentialErrors = {};
  for (const issue of error.issues) {
    const field = issue.path[0];
    if ((field === "email" || field === "password") && !errors[field]) {
      errors[field] = issue.message;
    }
  }
  return errors;
}
