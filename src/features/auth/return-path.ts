import { z } from "zod";

// Router state can be written by any script on the page, so only a same-origin path is trusted.
const ReturnStateSchema = z.object({
  from: z
    .string()
    .startsWith("/")
    .refine((path) => !path.startsWith("//")),
});

/** Where to go after signing in: the path RequireAuth saved, or home. */
export function returnPath(state: unknown): string {
  const parsed = ReturnStateSchema.safeParse(state);
  return parsed.success ? parsed.data.from : "/";
}
