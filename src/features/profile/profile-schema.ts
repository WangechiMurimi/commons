import { z } from "zod";
import { DisplayNameSchema } from "@/lib/display-name";

/** The signed-in user's own profile, as Settings shows it (ACC-1). */
export const ProfileSchema = z.object({ name: DisplayNameSchema });

export type Profile = z.infer<typeof ProfileSchema>;

/**
 * A name the user saves. Required, unlike a stored name: co-members see it in
 * shared spaces (SHR-2), so clearing it would leave them with no one to name.
 */
export const ProfileNameSchema = z
  .string()
  .trim()
  .min(1, "Name is required")
  // The profiles.display_name limit. max() counts UTF-16 units and the check's
  // char_length counts code points, so names with emoji reach it a little sooner.
  .max(80, "Keep the name to 80 characters or fewer");
