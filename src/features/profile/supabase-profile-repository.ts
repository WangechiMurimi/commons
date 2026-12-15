import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { DisplayNameSchema } from "@/lib/display-name";
import { ProfileServerError } from "./profile-repository";
import type { ProfileRepository } from "./profile-repository";
import { ProfileNameSchema } from "./profile-schema";
import type { Profile } from "./profile-schema";

/** A profiles row, as much of it as this repository reads (ADR 0015). */
const ProfileRowSchema = z.object({ display_name: DisplayNameSchema });

// The caller's own row or nothing: a sign-up trigger creates it, so nothing
// means an error, not a missing profile.
const RowsSchema = z.tuple([ProfileRowSchema]);

function toProfile(data: unknown): Profile {
  const result = RowsSchema.safeParse(data);
  if (!result.success) throw new ProfileServerError();
  return { name: result.data[0].display_name };
}

export function createSupabaseProfileRepository(
  client: SupabaseClient,
): ProfileRepository {
  async function signedInUserId() {
    const { data, error } = await client.auth.getSession();
    const userId = data.session?.user.id;
    if (error || !userId) throw new ProfileServerError();
    return userId;
  }

  return {
    async get() {
      const userId = await signedInUserId();
      // RLS also shows co-members' profiles, so ask for this user's row by id.
      const { data, error } = await client
        .from("profiles")
        .select("display_name")
        .eq("id", userId);
      if (error) throw new ProfileServerError();
      return toProfile(data);
    },

    async updateName(name) {
      const display_name = ProfileNameSchema.parse(name);
      const userId = await signedInUserId();
      const { data, error } = await client
        .from("profiles")
        .update({ display_name })
        .eq("id", userId)
        .select("display_name");
      if (error) throw new ProfileServerError();
      return toProfile(data);
    },
  };
}
