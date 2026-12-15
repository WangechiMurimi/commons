import { ProfileNameSchema } from "./profile-schema";
import type { Profile } from "./profile-schema";

/** A failure the server reported; `message` is safe to show the user. */
export class ProfileServerError extends Error {
  constructor() {
    super("Couldn't reach your profile. Try again.");
    this.name = "ProfileServerError";
  }
}

/** The signed-in user's profile. Photo and cover join it in a later change. */
export interface ProfileRepository {
  /** Throws ProfileServerError when it can't be read, such as when signed out. */
  get(): Promise<Profile>;
  /**
   * Validates with ProfileNameSchema (throws ZodError) and returns the saved
   * profile. On Supabase this is profiles.display_name, which co-members see.
   */
  updateName(name: string): Promise<Profile>;
}

export function createInMemoryProfileRepository(
  opts: { name?: string } = {},
): ProfileRepository {
  let profile: Profile = { name: opts.name ?? "" };

  return {
    async get() {
      return profile;
    },
    async updateName(name) {
      profile = { name: ProfileNameSchema.parse(name) };
      return profile;
    },
  };
}
